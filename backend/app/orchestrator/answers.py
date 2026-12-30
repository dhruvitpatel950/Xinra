"""The answers that Xinra writes now. An answer continues when the user leaves the chat."""

import asyncio
import logging
from collections.abc import AsyncIterator

from sqlalchemy.exc import SQLAlchemyError

from app.adapters.database import User
from app.adapters.openai_chat import ModelError
from app.orchestrator import chat
from app.services import conversations, documents

logger = logging.getLogger(__name__)

Event = tuple[str, dict]


class Run:
    """One answer with all its events, so a chat that opens later can show it from the start."""

    def __init__(self, turn: conversations.Turn, user: User) -> None:
        self.user_id = user.id
        self._events: list[Event] = [("message_started", {"conversation_id": turn.conversation_id})]
        self._changed = asyncio.Event()
        self._finished = False
        self.task = asyncio.create_task(self._write(turn, user))

    async def follow(self) -> AsyncIterator[Event]:
        """Yield the events until now, then each new one."""
        seen = 0
        while True:
            while seen < len(self._events):
                yield self._events[seen]
                seen += 1
            if self._finished:
                return
            await self._changed.wait()

    async def _write(self, turn: conversations.Turn, user: User) -> None:
        try:
            async for event in chat.answer(turn, user):
                self._add(event)
            self._add(("message_completed", {}))
        except Exception as error:
            self._add(("error", explain(error)))
        finally:
            _running.pop(turn.conversation_id, None)
            self._finished = True
            self._wake()

    def _add(self, event: Event) -> None:
        self._events.append(event)
        self._wake()

    def _wake(self) -> None:
        self._changed.set()
        self._changed = asyncio.Event()


# shortcut: known only in this process, save the events when Xinra uses more than one
_running: dict[int, Run] = {}


def start(turn: conversations.Turn, user: User) -> Run:
    run = _running[turn.conversation_id] = Run(turn, user)
    return run


def find(user_id: int, conversation_id: int) -> Run | None:
    run = _running.get(conversation_id)
    return run if run and run.user_id == user_id else None


async def stop(user_id: int, conversation_id: int) -> None:
    """Stop the answer of this chat, and wait until its text is saved."""
    if run := find(user_id, conversation_id):
        run.task.cancel()
        await asyncio.wait([run.task])


async def stop_all() -> None:
    """Save the unfinished answers when Xinra stops."""
    tasks = [run.task for run in _running.values()]
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)


def explain(error: Exception) -> dict:
    """Return an error for the user."""
    match error:
        case conversations.NotFound() | documents.NotFound():
            code, message, retryable = "not_found", "This chat or its book was deleted.", False
        case ModelError():
            code, message, retryable = error.code, error.message, error.retryable
        case SQLAlchemyError():
            logger.error("database not available error=%s", type(error).__name__)
            code, retryable = "no_database", True
            message = "Xinra's database is not available. Check that it is running."
        case _:
            # Only the type, because the text can contain a part of the answer.
            logger.error("answer failed error=%s", type(error).__name__)
            code, message, retryable = "failed", "Xinra could not finish the answer.", True
    return {"code": code, "message": message, "retryable": retryable}
