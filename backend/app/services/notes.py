from collections.abc import Sequence

from sqlmodel import col, delete, select, update

from app.adapters import database
from app.adapters.database import Document, Note
from app.services import documents


class NotFound(Exception):
    pass


def _owned(user_id: int, document_id: int, note_id: int):
    books = select(Document.id).where(Document.user_id == user_id)
    return (
        (Note.id == note_id) & (Note.document_id == document_id) & col(Note.document_id).in_(books)
    )


async def list_all(user_id: int, document_id: int) -> Sequence[Note]:
    """Return the notes of a book in the order of its pages. Notes without a page are first."""
    await documents.get(user_id, document_id)
    async with database.session() as session:
        found = await session.exec(
            select(Note)
            .where(Note.document_id == document_id)
            .order_by(col(Note.page).nulls_first(), col(Note.id))
        )
        return found.all()


async def latest(user_id: int) -> tuple[Note, str] | None:
    """Return the newest note of the user, with the title of its book."""
    async with database.session() as session:
        found = await session.exec(
            select(Note, Document.title)
            .join(Document)
            .where(Document.user_id == user_id)
            .order_by(col(Note.id).desc())
            .limit(1)
        )
        return found.one_or_none()


async def add(user_id: int, document_id: int, text: str, page: int | None) -> Note:
    await documents.get(user_id, document_id)
    note = Note(document_id=document_id, text=text, page=page)
    async with database.session() as session:
        session.add(note)
        await session.commit()
    return note


async def change(user_id: int, document_id: int, note_id: int, text: str, page: int | None) -> None:
    async with database.session() as session:
        changed = await session.exec(
            update(Note).where(_owned(user_id, document_id, note_id)).values(text=text, page=page)
        )
        await session.commit()
    if not changed.rowcount:
        raise NotFound


async def remove(user_id: int, document_id: int, note_id: int) -> None:
    async with database.session() as session:
        deleted = await session.exec(delete(Note).where(_owned(user_id, document_id, note_id)))
        await session.commit()
    if not deleted.rowcount:
        raise NotFound
