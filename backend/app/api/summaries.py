from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.api.auth import CurrentUser
from app.services import documents, summaries

router = APIRouter(prefix="/api/v1/documents/{document_id}/summary")


class Chapter(BaseModel):
    title: str
    page_start: int
    summary: str | None  # empty text: there is nothing to summarize


class Summary(BaseModel):
    summary: str | None
    sections: list[Chapter]
    running: bool
    error: str | None
    provider: str
    estimated_usd: float | None


@router.get("")
async def read_summary(document_id: int, user: CurrentUser) -> Summary:
    try:
        return await summaries.get(user.id, document_id)
    except documents.NotFound:
        raise HTTPException(404, "This book does not exist.") from None


@router.post("", status_code=202)
async def create_summary(document_id: int, user: CurrentUser, again: bool = False) -> None:
    """Send the text of the book to the AI provider. Only the user can start this.

    With `again`, this replaces the saved summaries.
    """
    try:
        await summaries.start(user.id, document_id, again)
    except documents.NotFound:
        raise HTTPException(404, "This book does not exist.") from None
    except documents.NotReady:
        raise HTTPException(409, "Athena has not read the PDF of this book yet.") from None
