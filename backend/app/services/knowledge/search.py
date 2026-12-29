from collections.abc import Sequence
from functools import partial

from anyio.to_thread import run_sync
from sqlmodel import col, select

from app.adapters import database, search_index
from app.adapters.database import Chunk, Document
from app.services import documents
from app.services.knowledge.embedding import embed


async def find(
    user_id: int,
    query: str,
    limit: int = 8,
    document_id: int | None = None,
    section_id: int | None = None,
) -> Sequence[Chunk]:
    """Return the passages of the user's documents that fit the query. Best first.

    A document, or one of its sections, can limit the search. A wrong ID raises an error,
    because an empty result would look as if the book says nothing about the query.
    """
    only = {"user_id": user_id}
    if document_id is not None:
        document = await documents.get(user_id, document_id)
        if document.status != "ready":
            raise documents.NotReady
        only["document_id"] = document_id
    if section_id is not None:
        if document_id is None or section_id not in [section.id for section in document.sections]:
            raise documents.NotFound
        only["section_id"] = section_id
    [vector] = await embed(user_id, [query])
    ids = await run_sync(partial(search_index.find, vector, query, **only))
    return (await load(user_id, ids))[:limit]


async def passage(user_id: int, document_id: int, chunk_id: int) -> str:
    """Return the text behind a source of an answer, without its first line, the path."""
    found = [chunk for chunk in await load(user_id, [chunk_id]) if chunk.document_id == document_id]
    if not found:
        raise documents.NotFound
    return found[0].text.partition("\n")[2]


async def load(user_id: int, ids: list[int]) -> Sequence[Chunk]:
    # The index can be out of date. PostgreSQL decides what the user can see.
    async with database.session() as session:
        found = await session.exec(
            select(Chunk)
            .join(Document)
            .where(
                col(Chunk.id).in_(ids), Document.user_id == user_id, Document.status == "ready"
            )
        )
        return sorted(found, key=lambda chunk: ids.index(chunk.id))
