import asyncio
import hashlib
import re
from collections.abc import Iterator, Sequence
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import BinaryIO
from uuid import uuid4

from anyio.to_thread import run_sync
from sqlalchemy.exc import IntegrityError
from sqlmodel import select, update
from sqlmodel.ext.asyncio.session import AsyncSession

from app.adapters import database, files, search_index
from app.adapters.database import Document
from app.services.knowledge import ingestion

COVER_SECONDS = 30
_one_cover = asyncio.Lock()  # a full shelf must not start a process for each book


class NotFound(Exception):
    pass


class NotReady(Exception):
    pass


class NotAPdf(Exception):
    pass


class HasFile(Exception):
    pass


def _checksum(file: BinaryIO) -> str:
    # The PDF header can start a little later than the first byte.
    if b"%PDF-" not in file.read(1024):
        raise NotAPdf
    file.seek(0)
    return hashlib.file_digest(file, "sha256").hexdigest()


async def _find(user_id: int, checksum: str) -> Document | None:
    async with database.session() as session:
        found = await session.exec(
            select(Document).where(Document.user_id == user_id, Document.checksum == checksum)
        )
        return found.one_or_none()


def _title(filename: str) -> str:
    """Return "my book" for "my-book.pdf"."""
    return re.sub(r"[-_\s\x00-\x1f\x7f]+", " ", Path(filename).stem).strip() or "Untitled"


async def _lock(session: AsyncSession, user_id: int, document_id: int) -> Document:
    """Return the document, and stop other changes to it until the session ends."""
    found = await session.exec(
        select(Document)
        .where(Document.id == document_id, Document.user_id == user_id)
        .with_for_update()
    )
    if document := found.one_or_none():
        return document
    raise NotFound


async def add(
    user_id: int, name: str, size: int, file: BinaryIO, document_id: int | None = None
) -> tuple[Document, bool]:
    """Save a PDF as a new book, or as the PDF of a book that has none.

    Return the book, and False if the user already had the same file.
    """
    checksum = await run_sync(_checksum, file)
    if existing := await _find(user_id, checksum):
        return existing, False

    name = name.replace("\0", "")[:255]  # PostgreSQL cannot store this character
    storage_key = f"{uuid4()}.pdf"
    # shortcut: a failure after this leaves an unused file, clean up when it wastes real space
    await run_sync(files.save, storage_key, file)
    try:
        async with database.session() as session:
            if document_id is None:
                document = Document(user_id=user_id, title=_title(name), sections=[])
                session.add(document)
            else:
                document = await _lock(session, user_id, document_id)
                if document.storage_key:
                    raise HasFile
            document.original_filename = name
            document.storage_key = storage_key
            document.checksum = checksum
            document.file_size = size
            document.status = "uploaded"
            await session.commit()
    except (NotFound, HasFile):
        await run_sync(files.delete, storage_key)
        raise
    except IntegrityError:
        # Another upload of the same file was faster. Only here is it certain that no row uses this one.
        await run_sync(files.delete, storage_key)
        existing = await _find(user_id, checksum)
        if not existing:
            raise
        return existing, False
    ingestion.wake()
    return document, True


async def add_without_file(user_id: int, title: str, author: str) -> Document:
    document = Document(user_id=user_id, title=title, author=author, status="no_file", sections=[])
    async with database.session() as session:
        session.add(document)
        await session.commit()
    return document


async def change(user_id: int, document_id: int, values: dict[str, str]) -> Document:
    """Change the title, the author, or the reading status."""
    async with database.session() as session:
        document = await _lock(session, user_id, document_id)
        for name, value in values.items():
            setattr(document, name, value)
        await session.commit()
        return document


async def read_file(user_id: int, document_id: int) -> tuple[Iterator[bytes], int]:
    """Return the PDF in pieces, and its size."""
    document = await get(user_id, document_id)
    found = document.storage_key and await run_sync(files.read, document.storage_key)
    if not found:
        raise NotFound
    return found


def _cover_key(storage_key: str) -> str:
    return storage_key.replace(".pdf", ".png")


async def cover(user_id: int, document_id: int) -> bytes:
    """Return the first page as a PNG image. Draw it only once, then keep it with the PDF."""
    document = await get(user_id, document_id)
    if not document.storage_key:
        raise NotFound
    key = _cover_key(document.storage_key)
    async with _one_cover:
        if saved := await run_sync(files.read, key):
            return await run_sync(b"".join, saved[0])
        with NamedTemporaryFile(suffix=".pdf") as file:
            if not await run_sync(files.load, document.storage_key, file):
                raise NotFound
            try:
                image = await ingestion.run_apart("cover", file.name, COVER_SECONDS)
            except TimeoutError:
                image = None
        if not image:
            raise NotFound
        async with database.session() as session:
            await _lock(session, user_id, document_id)  # a deleted book must not leave its cover
            await run_sync(files.save, key, BytesIO(image))
    return image


async def list_all(user_id: int) -> Sequence[Document]:
    """Return the documents, newest first."""
    async with database.session() as session:
        found = await session.exec(
            select(Document).where(Document.user_id == user_id).order_by(Document.id.desc())
        )
        return found.all()


async def get(user_id: int, document_id: int) -> Document:
    async with database.session() as session:
        found = await session.exec(
            select(Document).where(Document.id == document_id, Document.user_id == user_id)
        )
        if document := found.one_or_none():
            return document
        raise NotFound


async def retry(user_id: int, document_id: int) -> None:
    """Process a failed document again."""
    async with database.session() as session:
        changed = await session.exec(
            update(Document)
            .where(
                Document.id == document_id,
                Document.user_id == user_id,
                Document.status == "failed",
            )
            .values(status="uploaded", attempt_count=0, error_message=None)
        )
        await session.commit()
    if not changed.rowcount:
        raise NotFound
    ingestion.wake()


async def remove(user_id: int, document_id: int) -> None:
    async with database.session() as session:
        document = await _lock(session, user_id, document_id)
        # The file first: if this fails, the document stays in the list and the user can try again.
        if document.storage_key:
            await run_sync(files.delete, _cover_key(document.storage_key))
            await run_sync(files.delete, document.storage_key)
        await run_sync(search_index.delete, document_id)
        await session.delete(document)
        await session.commit()
