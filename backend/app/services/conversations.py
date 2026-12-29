import re
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy.orm import selectinload
from sqlmodel import col, delete, func, select, update

from app.adapters import database
from app.adapters.database import Conversation, Document, Message

TITLE_LENGTH = 80
# shortcut: older messages are forgotten, replace with a token limit when long chats need it
HISTORY_LIMIT = 20
CITATION = re.compile(r"\[S(\d+)\]")


class NotFound(Exception):
    pass


@dataclass
class Turn:
    conversation_id: int
    answer_id: int
    history: list[dict[str, str]]
    sources: list[dict]  # [S1] in the history is the first one
    document_id: int | None = None  # only for the chat of one book


def _owned(user_id: int, conversation_id: int):
    return (Conversation.id == conversation_id) & (Conversation.user_id == user_id)


def first_title(text: str) -> str:
    """Return the title of a new chat: the first question in one line."""
    return " ".join(text.split())[:TITLE_LENGTH]


async def start_turn(
    user_id: int,
    conversation_id: int | None,
    question: str | None,
    document_id: int | None = None,
    edit: bool = False,
) -> Turn:
    """Save the question and an empty answer. Without a question, answer the last one again.

    An edit replaces the last question.

    A document ID starts the chat of one book. An existing chat always keeps its own book.
    """
    async with database.session() as session:
        if conversation_id is None:
            if document_id is not None:
                owned = Document.id == document_id, Document.user_id == user_id
                if not (await session.exec(select(Document.id).where(*owned))).one_or_none():
                    raise NotFound
            conversation = Conversation(
                user_id=user_id, document_id=document_id, title=first_title(question)
            )
            session.add(conversation)
            await session.flush()  # PostgreSQL creates the ID here
            conversation_id = conversation.id
        else:
            found = await session.exec(
                update(Conversation)
                .where(_owned(user_id, conversation_id))
                .values(updated_at=func.now())
                .returning(Conversation.document_id)
            )
            if not (row := found.one_or_none()):
                raise NotFound
            document_id = row.document_id

        in_conversation = Message.conversation_id == conversation_id
        if question is None or edit:
            last_question = (
                select(func.max(Message.id))
                .where(in_conversation, Message.role == "user")
                .scalar_subquery()
            )
            await session.exec(delete(Message).where(in_conversation, Message.id > last_question))
            if question is not None:
                edited = (await session.exec(select(Message).where(Message.id == last_question))).one()
                await session.exec(  # a title that is still the question changes with it
                    update(Conversation)
                    .where(
                        Conversation.id == conversation_id,
                        Conversation.title == first_title(edited.content),
                    )
                    .values(title=first_title(question))
                )
                edited.content = question
        else:
            session.add(
                Message(
                    conversation_id=conversation_id,
                    role="user",
                    content=question,
                    status="complete",
                )
            )
            await session.flush()  # the question must get a lower ID than the answer
        # Saved now, so a retry can remove it and a late save cannot bring the old answer back.
        answer = Message(
            conversation_id=conversation_id, role="assistant", content="", status="incomplete"
        )
        session.add(answer)
        recent = await session.exec(
            select(Message)
            .where(in_conversation, Message.content != "")
            .order_by(Message.id.desc())
            .limit(HISTORY_LIMIT)
        )
        history, sources = [], []
        for message in reversed(recent.all()):
            # Each answer starts at [S1], but the model needs a different ID for each source.
            content = CITATION.sub(
                lambda match: f"[S{int(match[1]) + len(sources)}]" if message.sources else match[0],
                message.content,
            )
            history.append({"role": message.role, "content": content})
            sources += message.sources
        await session.commit()
        return Turn(conversation_id, answer.id, history, sources, document_id)


async def save_answer(answer_id: int, content: str, complete: bool, sources: list[dict]) -> None:
    async with database.session() as session:
        # An update, not a loaded object: a retry can delete this answer at the same time.
        await session.exec(
            update(Message)
            .where(Message.id == answer_id)
            .values(
                content=content.replace("\0", ""),  # PostgreSQL cannot store this character
                status="complete" if complete else "incomplete",
                sources=sources,
            )
        )
        await session.commit()


async def list_all(user_id: int, query: str = "") -> Sequence[Conversation]:
    """Return the conversations, last used first. A query must be in the title or in a message."""
    # shortcut: this reads every message of the user, add a text index when the search gets slow
    in_messages = select(Message.conversation_id).where(
        col(Message.content).icontains(query, autoescape=True)
    )
    matches = col(Conversation.title).icontains(query, autoescape=True) | col(Conversation.id).in_(in_messages)
    async with database.session() as session:
        found = await session.exec(
            select(Conversation)
            .where(Conversation.user_id == user_id, *([matches] if query else []))
            .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
        )
        return found.all()


async def get(user_id: int, conversation_id: int) -> Conversation:
    """Return the conversation with its messages."""
    async with database.session() as session:
        found = await session.exec(
            select(Conversation)
            .where(_owned(user_id, conversation_id))
            .options(selectinload(Conversation.messages))
        )
        conversation = found.one_or_none()
        if not conversation:
            raise NotFound
        return conversation


async def change(user_id: int, conversation_id: int, values: dict[str, str | bool]) -> None:
    """Change the title, or pin the conversation. This does not count as a use."""
    async with database.session() as session:
        changed = await session.exec(
            update(Conversation).where(_owned(user_id, conversation_id)).values(**values)
        )
        if not changed.rowcount:
            raise NotFound
        await session.commit()


async def remove(user_id: int, conversation_id: int) -> None:
    """Delete a conversation. The database deletes its messages too, but keeps the costs."""
    async with database.session() as session:
        deleted = await session.exec(delete(Conversation).where(_owned(user_id, conversation_id)))
        if not deleted.rowcount:
            raise NotFound
        await session.commit()
