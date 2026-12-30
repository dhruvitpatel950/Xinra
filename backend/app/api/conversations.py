from datetime import datetime
from typing import Annotated, Literal, Self

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator

from app.api.auth import CurrentUser
from app.orchestrator import answers
from app.services import conversations, titles

router = APIRouter(prefix="/api/v1/conversations")


class ConversationSummary(BaseModel):
    id: int
    title: str
    document_id: int | None  # only for the chat of one book
    pinned: bool
    updated_at: datetime


class ConversationChange(BaseModel):
    """Only the fields that change."""

    title: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=80, pattern=r"^[^\x00-\x1f\x7f]*$"
        ),
    ] = None
    pinned: bool = None

    @model_validator(mode="after")
    def changes_something(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Send a title or a pin.")
        return self


class Source(BaseModel):
    chunk_id: int | None = None  # empty in old answers
    document_id: int
    document: str
    section: str | None
    page_start: int
    page_end: int


class Message(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    role: Literal["user", "assistant"]
    content: str
    status: Literal["complete", "incomplete"]
    sources: list[Source]


class Conversation(ConversationSummary):
    model_config = ConfigDict(from_attributes=True)

    messages: list[Message]
    answering: bool = False  # Xinra writes an answer now


@router.get("")
async def list_conversations(
    user: CurrentUser,
    query: Annotated[
        str, Query(max_length=200, pattern=r"^[^\x00]*$", description="Words in the title or in a message.")
    ] = "",
) -> list[ConversationSummary]:
    return await conversations.list_all(user.id, query.strip())


@router.get("/{conversation_id}")
async def get_conversation(conversation_id: int, user: CurrentUser) -> Conversation:
    # Before the messages: an answer that ends now is then complete in them, or its stream is gone.
    answering = answers.find(user.id, conversation_id) is not None
    try:
        found = await conversations.get(user.id, conversation_id)
    except conversations.NotFound:
        raise HTTPException(404, "This chat does not exist.") from None
    return Conversation.model_validate(found).model_copy(update={"answering": answering})


@router.patch("/{conversation_id}", status_code=204)
async def change_conversation(
    conversation_id: int, change: ConversationChange, user: CurrentUser
) -> None:
    try:
        await conversations.change(user.id, conversation_id, change.model_dump(exclude_unset=True))
    except conversations.NotFound:
        raise HTTPException(404, "This chat does not exist.") from None


@router.post("/{conversation_id}/title", status_code=204)
async def name_conversation(conversation_id: int, user: CurrentUser) -> None:
    """Name the chat by its subject. Without a subject or a model, the title stays."""
    try:
        await titles.create(user.id, conversation_id)
    except conversations.NotFound:
        raise HTTPException(404, "This chat does not exist.") from None


@router.delete("/{conversation_id}", status_code=204)
async def delete_conversation(conversation_id: int, user: CurrentUser) -> None:
    await answers.stop(user.id, conversation_id)
    try:
        await conversations.remove(user.id, conversation_id)
    except conversations.NotFound:
        raise HTTPException(404, "This chat does not exist.") from None
