from datetime import datetime
from decimal import Decimal

from sqlalchemy import URL, BigInteger, DateTime, Identity, Index, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool
from sqlmodel import Field, Relationship, SQLModel, UniqueConstraint
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.config import settings


# IDs and times are None only until PostgreSQL fills them in.
def _id():
    return Field(
        default=None, primary_key=True, sa_type=BigInteger, sa_column_args=[Identity()]
    )


def _now():
    return Field(default=None, nullable=False, sa_column_kwargs={"server_default": func.now()})


class ModelCall(SQLModel, table=True):
    """One request to a paid model. Empty tokens mean that the provider did not report them."""

    __tablename__ = "model_calls"

    id: int | None = _id()
    user_id: int = Field(foreign_key="users.id", index=True, sa_type=BigInteger)
    created_at: datetime | None = _now()
    model: str = Field(sa_type=Text)
    input_tokens: int | None = None
    cached_tokens: int | None = None
    cache_write_tokens: int | None = None
    output_tokens: int | None = None
    # Saved with the call, so a later price change does not change old costs.
    paid_usd: Decimal | None = None
    full_price_usd: Decimal | None = None


class User(SQLModel, table=True):
    """A person with a login. The migration creates the first one, without a password."""

    __tablename__ = "users"
    # People log in with one of these, so "Asha" and "asha" must be the same person.
    __table_args__ = (
        Index("ix_users_name", func.lower(text("display_name")), unique=True),
        Index("ix_users_email", func.lower(text("email")), unique=True),
    )

    id: int | None = _id()
    display_name: str = Field(sa_type=Text)  # the username, and how Xinra calls the person
    email: str | None = Field(default=None, sa_type=Text)
    password_hash: str | None = Field(default=None, sa_type=Text)  # empty: can be registered
    created_at: datetime | None = _now()


class LoginSession(SQLModel, table=True):
    """One browser where a user is logged in."""

    __tablename__ = "login_sessions"

    token_hash: str = Field(primary_key=True, sa_type=Text)
    user_id: int = Field(
        foreign_key="users.id", ondelete="CASCADE", index=True, sa_type=BigInteger
    )
    expires_at: datetime = Field(sa_type=DateTime(timezone=True))


class Conversation(SQLModel, table=True):
    __tablename__ = "conversations"

    id: int | None = _id()
    user_id: int = Field(foreign_key="users.id", index=True, sa_type=BigInteger)
    # Only for the chat of one book. The chat is deleted with its book, so it can never use another one.
    document_id: int | None = Field(
        default=None, foreign_key="documents.id", ondelete="CASCADE", index=True, sa_type=BigInteger
    )
    title: str = Field(sa_type=Text)
    pinned: bool = Field(default=False, sa_column_kwargs={"server_default": text("false")})
    created_at: datetime | None = _now()
    updated_at: datetime | None = _now()

    messages: list["Message"] = Relationship(sa_relationship_kwargs={"order_by": "Message.id"})


class Message(SQLModel, table=True):
    __tablename__ = "messages"

    id: int | None = _id()
    conversation_id: int = Field(
        foreign_key="conversations.id", ondelete="CASCADE", index=True, sa_type=BigInteger
    )
    role: str = Field(sa_type=Text)  # user or assistant
    content: str = Field(sa_type=Text)
    status: str = Field(sa_type=Text)  # complete or incomplete
    # The cited passages, without their text. [S1] in the content is the first one.
    sources: list[dict] = Field(
        default_factory=list, sa_type=JSONB, nullable=False, sa_column_kwargs={"server_default": "[]"}
    )
    created_at: datetime | None = _now()


class Document(SQLModel, table=True):
    """One book on the shelf. Its PDF is in RustFS, but a book can also have none yet."""

    __tablename__ = "documents"
    __table_args__ = (UniqueConstraint("user_id", "checksum"),)

    id: int | None = _id()
    user_id: int = Field(foreign_key="users.id", sa_type=BigInteger)
    title: str = Field(sa_type=Text)
    author: str = Field(default="", sa_type=Text, sa_column_kwargs={"server_default": ""})
    reading_status: str = Field(  # wishlist, ongoing, or read
        default="wishlist", sa_type=Text, sa_column_kwargs={"server_default": "wishlist"}
    )
    # These four are empty only for a book without a PDF.
    original_filename: str | None = Field(default=None, sa_type=Text)  # never a path
    storage_key: str | None = Field(default=None, sa_type=Text)
    checksum: str | None = Field(default=None, sa_type=Text)  # SHA-256
    file_size: int | None = None  # bytes
    created_at: datetime | None = _now()
    status: str = Field(  # no_file, uploaded, processing, ready, or failed
        default="uploaded", sa_type=Text, sa_column_kwargs={"server_default": "uploaded"}
    )
    attempt_count: int = Field(default=0, sa_column_kwargs={"server_default": "0"})
    error_message: str | None = Field(default=None, sa_type=Text)
    page_count: int | None = None
    current_page: int | None = None  # where the user stopped reading
    read_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))
    structure_source: str | None = Field(default=None, sa_type=Text)  # outline or headings
    summary: str | None = Field(default=None, sa_type=Text)  # empty until the user asks for it

    sections: list["Section"] = Relationship(
        sa_relationship_kwargs={
            "order_by": "Section.id",
            "lazy": "selectin",
            "passive_deletes": "all",  # PostgreSQL deletes them
        }
    )


class Section(SQLModel, table=True):
    """One chapter of a document. Pages are positions in the PDF, starting at 1."""

    __tablename__ = "sections"

    id: int | None = _id()
    document_id: int = Field(
        foreign_key="documents.id", ondelete="CASCADE", index=True, sa_type=BigInteger
    )
    title: str = Field(sa_type=Text)
    page_start: int
    page_end: int
    # None: not created yet. "": the pages have no content to summarize, such as a list of contents.
    summary: str | None = Field(default=None, sa_type=Text)


class Chunk(SQLModel, table=True):
    """A passage that search can find. It has no section if it is outside all chapters."""

    __tablename__ = "chunks"
    __table_args__ = (UniqueConstraint("document_id", "chunk_index"),)

    id: int | None = _id()
    document_id: int = Field(foreign_key="documents.id", ondelete="CASCADE", sa_type=BigInteger)
    section_id: int | None = Field(
        default=None, foreign_key="sections.id", ondelete="CASCADE", index=True, sa_type=BigInteger
    )
    chunk_index: int
    page_start: int
    page_end: int
    text: str = Field(sa_type=Text)

    document: Document = Relationship(sa_relationship_kwargs={"lazy": "selectin"})
    section: Section | None = Relationship(sa_relationship_kwargs={"lazy": "selectin"})


class Note(SQLModel, table=True):
    """A note that the user wrote about a book. It belongs to the owner of the book."""

    __tablename__ = "notes"

    id: int | None = _id()
    document_id: int = Field(
        foreign_key="documents.id", ondelete="CASCADE", index=True, sa_type=BigInteger
    )
    page: int | None = None
    text: str = Field(sa_type=Text)
    created_at: datetime | None = _now()


# shortcut: a new connection for each use, add a pool when many people use Xinra at the same time
engine = create_async_engine(
    URL.create(
        "postgresql+psycopg",
        username="athena",
        password=settings.postgres_password.get_secret_value(),
        host=settings.postgres_host,
        port=settings.postgres_port,
        database="athena",
    ),
    poolclass=NullPool,
    hide_parameters=True,  # keep messages out of error logs
    connect_args={"connect_timeout": 5},
)


def session() -> AsyncSession:
    # Async code cannot reload values when it reads them, so keep them after a commit.
    return AsyncSession(engine, expire_on_commit=False)
