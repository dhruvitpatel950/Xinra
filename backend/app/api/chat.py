from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel, StringConstraints, model_validator
from sqlalchemy.exc import SQLAlchemyError

from app.api.auth import CurrentUser
from app.orchestrator import answers
from app.services import conversations

router = APIRouter(prefix="/api/v1")

# PostgreSQL cannot store the character \x00.
Question = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=50_000, pattern=r"^[^\x00]*$"
    ),
]


class ChatRequest(BaseModel):
    conversation_id: int | None = None  # empty: start a new conversation
    document_id: int | None = None  # only for a new conversation: search only this book
    content: Question | None = None  # empty: answer the last question again
    edit: bool = False  # replace the last question, and answer the new one

    @model_validator(mode="after")
    def has_a_question(self):
        if self.conversation_id is None and self.content is None:
            raise ValueError("Send a message, or a conversation to answer again.")
        if self.edit and (self.conversation_id is None or self.content is None):
            raise ValueError("An edit needs a conversation and a message.")
        return self


def _current_run(conversation_id: int, user: CurrentUser) -> answers.Run:
    if run := answers.find(user.id, conversation_id):
        return run
    raise HTTPException(404, "Xinra is not writing an answer in this chat.")


@router.post("/chat", response_class=EventSourceResponse)
async def send_message(request: ChatRequest, user: CurrentUser) -> AsyncIterator[ServerSentEvent]:
    """Answer a message. The answer continues if the browser leaves."""
    try:
        if request.conversation_id is not None:
            await answers.stop(user.id, request.conversation_id)
        turn = await conversations.start_turn(
            user.id, request.conversation_id, request.content, request.document_id, request.edit
        )
    except (conversations.NotFound, SQLAlchemyError) as error:
        yield ServerSentEvent(event="error", data=answers.explain(error))
        return
    async for event, data in answers.start(turn, user).follow():
        yield ServerSentEvent(event=event, data=data)


@router.get("/chat/{conversation_id}", response_class=EventSourceResponse)
async def follow_answer(
    run: Annotated[answers.Run, Depends(_current_run)],
) -> AsyncIterator[ServerSentEvent]:
    """Show the answer that Xinra writes now, from its start."""
    async for event, data in run.follow():
        yield ServerSentEvent(event=event, data=data)


@router.post("/chat/{conversation_id}/stop", status_code=204)
async def stop_answer(conversation_id: int, user: CurrentUser) -> None:
    await answers.stop(user.id, conversation_id)
