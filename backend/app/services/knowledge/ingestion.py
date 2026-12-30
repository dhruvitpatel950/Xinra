import asyncio
import json
import logging
import re
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

from anyio.to_thread import run_sync
from sqlmodel import col, delete, select

from app.adapters import database, files, search_index
from app.adapters.database import Chunk, Document, Section
from app.adapters.openai_chat import ModelError
from app.adapters.openai_embeddings import MAX_TEXTS
from app.services.knowledge.embedding import embed
from app.services.knowledge.extract import split

logger = logging.getLogger(__name__)

TIME_LIMIT_SECONDS = 600
MAX_ATTEMPTS = 3
RETRY_SECONDS = 30
PART_CHARS = 800  # about 200 tokens, small enough for one idea
UNREADABLE = "Xinra could not read this PDF."

_new_work = asyncio.Event()


def wake() -> None:
    """Tell the worker that a document is waiting."""
    _new_work.set()


async def run() -> None:
    """Process the waiting documents one by one, until Xinra stops."""
    global _new_work
    _new_work = asyncio.Event()
    while True:
        _new_work.clear()
        try:
            while await process_next():
                pass
        except Exception as error:  # the worker must survive everything, such as a storage outage
            # Only the type, because the text can contain a part of the document.
            logger.error("ingestion stopped error=%s", type(error).__name__)
            await asyncio.sleep(RETRY_SECONDS)
            continue
        await _new_work.wait()


async def process_next() -> bool:
    """Process the oldest waiting document. Return False if there is none."""
    async with database.session() as session:
        found = await session.exec(
            select(Document)
            # Only one worker exists, so "processing" means that Xinra stopped before the end.
            .where(col(Document.status).in_(["uploaded", "processing"]))
            .order_by(col(Document.id))
            .limit(1)
        )
        document = found.one_or_none()
    if not document:
        return False
    if document.attempt_count >= MAX_ATTEMPTS:
        await _finish(document.id, {"error": UNREADABLE})
        return True

    await run_sync(search_index.prepare)  # if Qdrant is down, wait before anything costs money
    with NamedTemporaryFile(suffix=".pdf") as file:
        if not await run_sync(files.load, document.storage_key, file):
            await _finish(document.id, {"error": "The PDF file is missing. Delete it, then upload it again."})
            return True
        # Count the attempt before the work, so one bad PDF cannot stop Xinra at every start.
        async with database.session() as session:
            if not (current := await session.get(Document, document.id, with_for_update=True)):
                return True  # deleted a moment ago
            current.status = "processing"
            current.attempt_count += 1
            await session.commit()
        result = await _extract(file.name)
    if "error" not in result:
        chunks = await _save(document.id, result)
        try:
            await _index(document, chunks)
        except ModelError as error:
            result = {"error": error.message}
    await _finish(document.id, result)
    return True


async def run_apart(module: str, path: str, seconds: float) -> bytes | None:
    """Run a module on a PDF in its own process. Return None after a crash, or raise TimeoutError."""
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", f"app.services.knowledge.{module}", path,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
        env={},  # a PDF that takes over this process finds no keys here
    )
    try:
        async with asyncio.timeout(seconds):
            output, _ = await process.communicate()
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()
    if process.returncode != 0:
        logger.warning("%s crashed code=%d", module, process.returncode)
        return None
    return output


async def _extract(path: str) -> dict:
    try:
        output = await run_apart("extract", path, TIME_LIMIT_SECONDS)
    except TimeoutError:
        return {"error": "This PDF took too long to read."}
    return {"error": UNREADABLE} if output is None else json.loads(output)


def file_title(filename: str) -> str:
    """Return "my book" for "my-book.pdf"."""
    return re.sub(r"[-_\s\x00-\x1f\x7f]+", " ", Path(filename).stem).strip() or "Untitled"


async def _save(document_id: int, result: dict) -> list[Chunk]:
    """Replace the chapters and the chunks of a document. Return the new chunks."""
    async with database.session() as session:
        document = await session.get(Document, document_id, with_for_update=True)
        if not document:
            return []  # deleted during the work
        document.page_count = result["page_count"]
        document.structure_source = result["structure_source"]
        # The PDF often knows its name better than the file. Never replace what the user wrote.
        if document.title == file_title(document.original_filename):
            document.title = result["title"] or document.title
            document.author = document.author or result["author"]
        for table in (Chunk, Section):
            await session.exec(delete(table).where(table.document_id == document_id))
        sections = [Section(document_id=document_id, **section) for section in result["sections"]]
        session.add_all(sections)
        await session.flush()  # to get the section IDs
        chunks = []
        for index, chunk in enumerate(result["chunks"]):
            section = chunk.pop("section")
            section_id = None if section is None else sections[section].id
            title = "" if section is None else sections[section].title
            path = _path(document.title, title, chunk.pop("topics"))
            # shortcut: the path is a part of the text, a book that is renamed later keeps its old name here
            chunk["text"] = f"{path}\n{chunk['text']}"
            chunks.append(
                Chunk(document_id=document_id, section_id=section_id, chunk_index=index, **chunk)
            )
        session.add_all(chunks)
        await session.commit()
    return chunks


def _path(book: str, chapter: str, topics: list[str]) -> str:
    """Return "Book > Chapter > Topic", so a passage is clear without the text around it."""
    # The heading of a chapter often repeats its title.
    topics = [topic for topic in topics if topic.lower() not in chapter.lower()]
    return " > ".join(part for part in [book, chapter, *topics] if part)[:500]


def _parts(text: str) -> list[str]:
    """Split a chunk into small parts for the search. Each part keeps the path of the chunk."""
    path, _, body = text.partition("\n")
    parts = [""]
    for paragraph in body.split("\n"):
        for piece in split(paragraph, PART_CHARS):
            if len(parts[-1]) + len(piece) + 1 > PART_CHARS:
                parts.append("")
            parts[-1] += "\n" * bool(parts[-1]) + piece
    return [f"{path}\n{part}" for part in parts if part]


async def _index(document: Document, chunks: list[Chunk]) -> None:
    await run_sync(search_index.delete, document.id)  # the points of an earlier attempt
    parts = [(chunk, part) for chunk in chunks for part in _parts(chunk.text)]
    for start in range(0, len(parts), MAX_TEXTS):
        batch = parts[start : start + MAX_TEXTS]
        vectors = await embed(document.user_id, [part for _, part in batch])
        await run_sync(search_index.save, document.user_id, batch, vectors)


async def _finish(document_id: int, result: dict) -> None:
    async with database.session() as session:
        document = await session.get(Document, document_id, with_for_update=True)
        if not document:  # deleted during the work
            await run_sync(search_index.delete, document_id)
            return
        document.error_message = result.get("error")
        document.status = "failed" if document.error_message else "ready"
        await session.commit()
    logger.info("ingestion document=%d status=%s", document_id, document.status)
