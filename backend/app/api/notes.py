from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from app.api.auth import CurrentUser
from app.services import documents, notes

router = APIRouter(prefix="/api/v1/documents/{document_id}/notes")
all_books = APIRouter(prefix="/api/v1/notes")


class NewNote(BaseModel):
    # PostgreSQL cannot store the character \x00.
    text: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=20_000, pattern=r"^[^\x00]*$"
        ),
    ]
    page: Annotated[int, Field(ge=1, le=100_000)] | None = None


class Note(NewNote):
    id: int


class LatestNote(Note):
    document_id: int
    document: str


@all_books.get("/latest")
async def latest_note(user: CurrentUser) -> LatestNote | None:
    if not (found := await notes.latest(user.id)):
        return None
    note, title = found
    return LatestNote(**note.model_dump(), document=title)


@router.get("")
async def list_notes(document_id: int, user: CurrentUser) -> list[Note]:
    try:
        return await notes.list_all(user.id, document_id)
    except documents.NotFound:
        raise HTTPException(404, "This book does not exist.") from None


@router.post("", status_code=201)
async def add_note(document_id: int, note: NewNote, user: CurrentUser) -> Note:
    try:
        return await notes.add(user.id, document_id, note.text, note.page)
    except documents.NotFound:
        raise HTTPException(404, "This book does not exist.") from None


@router.put("/{note_id}", status_code=204)
async def change_note(document_id: int, note_id: int, note: NewNote, user: CurrentUser) -> None:
    try:
        await notes.change(user.id, document_id, note_id, note.text, note.page)
    except notes.NotFound:
        raise HTTPException(404, "This note does not exist.") from None


@router.delete("/{note_id}", status_code=204)
async def delete_note(document_id: int, note_id: int, user: CurrentUser) -> None:
    try:
        await notes.remove(user.id, document_id, note_id)
    except notes.NotFound:
        raise HTTPException(404, "This note does not exist.") from None
