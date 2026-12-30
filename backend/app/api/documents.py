from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StringConstraints

from app.api.auth import CurrentUser
from app.services import documents
from app.services.knowledge import search

# The web page allows 100 MB. The rest is for the other parts of the request.
MAX_UPLOAD_BYTES = 101 * 1024 * 1024
PRIVATE_FILE = {
    "Cache-Control": "no-store",  # another person can use the same browser
    "X-Content-Type-Options": "nosniff",  # never show an uploaded file as a web page
}

router = APIRouter(prefix="/api/v1/documents")


def _line(**limits) -> StringConstraints:
    # One line of text, because the title becomes a part of the instructions for the model.
    return StringConstraints(
        strip_whitespace=True, max_length=300, pattern=r"^[^\x00-\x1f\x7f]*$", **limits
    )


Title = Annotated[str, _line(min_length=1)]
Author = Annotated[str, _line()]
ReadingStatus = Literal["wishlist", "ongoing", "read"]


class NewBook(BaseModel):
    title: Title
    author: Author = ""


class BookChange(BaseModel):
    """Only the fields that change."""

    title: Title = None
    author: Author = None
    reading_status: ReadingStatus = None
    current_page: Annotated[int, Field(ge=1, le=100_000)] = None


class Passage(BaseModel):
    text: str


class Section(BaseModel):
    title: str
    page_start: int
    page_end: int


class Document(BaseModel):
    id: int
    title: str
    author: str
    reading_status: ReadingStatus
    file_size: int | None
    created_at: datetime
    status: str
    error_message: str | None
    page_count: int | None
    current_page: int | None
    read_at: datetime | None
    structure_source: str | None
    sections: list[Section]


@router.post("", status_code=201, max_body_size=MAX_UPLOAD_BYTES)
async def upload_document(
    file: UploadFile, response: Response, user: CurrentUser
) -> Document:
    """Save a PDF. The status is 200 if the same file is already in the library."""
    try:
        document, is_new = await documents.add(user.id, file.filename, file.size, file.file)
    except documents.NotAPdf:
        raise HTTPException(415, "This file is not a PDF.") from None
    if not is_new:
        response.status_code = 200
    return document


@router.post("/wishlist", status_code=201)
async def add_wishlist_book(book: NewBook, user: CurrentUser) -> Document:
    """Add a book that has no PDF yet."""
    return await documents.add_without_file(user.id, book.title, book.author)


@router.put("/{document_id}/file", max_body_size=MAX_UPLOAD_BYTES)
async def upload_file(document_id: int, file: UploadFile, user: CurrentUser) -> Document:
    """Add the PDF of a book that has none. Another book is the answer if it already has this PDF."""
    try:
        document, _ = await documents.add(user.id, file.filename, file.size, file.file, document_id)
    except documents.NotAPdf:
        raise HTTPException(415, "This file is not a PDF.") from None
    except documents.NotFound:
        raise HTTPException(404, "This book does not exist.") from None
    except documents.HasFile:
        raise HTTPException(409, "This book already has a PDF.") from None
    return document


@router.get("/{document_id}/file", response_class=StreamingResponse)
async def read_file(document_id: int, user: CurrentUser) -> StreamingResponse:
    try:
        content, size = await documents.read_file(user.id, document_id)
    except documents.NotFound:
        raise HTTPException(404, "This PDF does not exist.") from None
    headers = {"Content-Length": str(size)} | PRIVATE_FILE
    return StreamingResponse(content, media_type="application/pdf", headers=headers)


@router.get("/{document_id}/cover", response_class=Response)
async def read_cover(document_id: int, user: CurrentUser) -> Response:
    try:
        image = await documents.cover(user.id, document_id)
    except documents.NotFound:
        raise HTTPException(404, "This book has no cover.") from None
    return Response(image, media_type="image/png", headers=PRIVATE_FILE)


@router.get("/{document_id}/passages/{chunk_id}")
async def read_passage(document_id: int, chunk_id: int, user: CurrentUser) -> Passage:
    try:
        return Passage(text=await search.passage(user.id, document_id, chunk_id))
    except documents.NotFound:
        raise HTTPException(404, "This passage does not exist.") from None


@router.patch("/{document_id}")
async def change_book(document_id: int, change: BookChange, user: CurrentUser) -> Document:
    try:
        return await documents.change(user.id, document_id, change.model_dump(exclude_unset=True))
    except documents.NotFound:
        raise HTTPException(404, "This book does not exist.") from None


@router.get("")
async def list_documents(user: CurrentUser) -> list[Document]:
    return await documents.list_all(user.id)


@router.post("/{document_id}/retry", status_code=204)
async def retry_document(document_id: int, user: CurrentUser) -> None:
    try:
        await documents.retry(user.id, document_id)
    except documents.NotFound:
        raise HTTPException(404, "There is no failed document with this ID.") from None


@router.delete("/{document_id}", status_code=204)
async def delete_document(document_id: int, user: CurrentUser) -> None:
    try:
        await documents.remove(user.id, document_id)
    except documents.NotFound:
        raise HTTPException(404, "This document does not exist.") from None
