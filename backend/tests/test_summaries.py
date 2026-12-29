import asyncio

from pydantic import SecretStr
from sqlalchemy import insert, select, update

from app.adapters.database import Document, ModelCall, User
from app.adapters.openai_chat import ModelError, TokenUsage
from app.core.config import settings
from app.services import summaries
from fake_model import use_model
from test_documents import DOCUMENTS, empty_library  # noqa: F401
from test_ingestion import make_pdf, process
from test_search import BOOK

USAGE = TokenUsage(1000, 0, 0, 10)


def answers(monkeypatch, *replies):
    """Each reply is one request to the model. Return the texts that the model received."""
    seen, replies = [], list(replies)

    async def stream_reply(instructions, messages, **options):
        seen.append(messages[0]["content"])
        reply = replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        yield USAGE
        yield reply

    use_model(monkeypatch, stream_reply)
    return seen


def create(book, again=False):
    async def run():
        await summaries.start(1, book, again)
        await summaries.start(1, book)  # a second click does not start it again
        await asyncio.gather(*summaries._running.values())

    asyncio.run(run())


def saved(client, book):
    summary = client.get(f"{DOCUMENTS}/{book}/summary").json()
    return summary["summary"], [chapter["summary"] for chapter in summary["sections"]], summary["error"]


def test_continues_after_an_error_and_never_pays_twice(client, db, monkeypatch):
    book = process(client, BOOK)["id"]
    before = client.get(f"{DOCUMENTS}/{book}/summary").json()
    assert (before["provider"], before["running"]) == ("OpenAI", False) and before["estimated_usd"] > 0

    first = answers(monkeypatch, "Cats sleep.", ModelError("incomplete", "Stopped.", True))
    create(book)
    summary, chapters, error = saved(client, book)
    assert (summary, chapters) == (None, ["Cats sleep.", None, None]) and error
    assert "Cats sleep for most of the day." in first[0] and "select_related" not in first[0]
    assert "book > Cats" not in first[0]

    second = answers(monkeypatch, "NONE.", "Servers listen.", "The book.")
    create(book)
    assert saved(client, book) == ("The book.", ["Cats sleep.", "", "Servers listen."], None)
    assert "# Cats\nCats sleep." in second[2] and "# Tables" not in second[2]

    create(book)
    assert len(second) == 3
    calls = db.scalars(select(ModelCall.input_tokens).where(ModelCall.model == "gpt-6-luna")).all()
    assert calls.count(1000) == 4


def test_creates_a_finished_summary_again(client, db, monkeypatch):
    book = process(client, BOOK)["id"]
    price = client.get(f"{DOCUMENTS}/{book}/summary").json()["estimated_usd"]
    answers(monkeypatch, "Old", "Old", "Old", "Old book")
    create(book)
    assert client.get(f"{DOCUMENTS}/{book}/summary").json()["estimated_usd"] == price

    monkeypatch.setattr(settings, "openai_api_key", SecretStr(""))
    create(book, again=True)  # without a key, the old summary stays
    assert saved(client, book)[:2] == ("Old book", ["Old"] * 3)

    seen = answers(monkeypatch, "New", "New", "New", "New book")
    create(book, again=True)
    assert saved(client, book) == ("New book", ["New"] * 3, None)
    assert "Old" not in seen[3]


def test_long_book_without_chapters_is_read_in_parts(client, db, monkeypatch):
    book = process(client, make_pdf([[(10, "Cats sleep for most of the day.")], [(10, "Servers listen on a port.")]]))["id"]
    monkeypatch.setattr(summaries, "MAX_CHARS", 40)
    seen = answers(monkeypatch, "A", "B", "The book.")
    create(book)
    assert saved(client, book) == ("The book.", [], None)
    assert "A\n\nB" in seen[2]


def test_deleted_book_stops_the_work(client, db, monkeypatch):
    book = process(client, BOOK)["id"]
    seen = []

    async def stream_reply(instructions, messages, **options):
        seen.append(messages)
        db.execute(Document.__table__.delete())
        yield "Late"

    use_model(monkeypatch, stream_reply)
    create(book)
    assert len(seen) == 1
    assert client.get(f"{DOCUMENTS}/{book}/summary").status_code == 404
    assert not summaries._running


def test_needs_a_pdf_and_the_owner(client, db):
    paper = client.post(f"{DOCUMENTS}/wishlist", json={"title": "Dune"}).json()["id"]
    assert client.post(f"{DOCUMENTS}/{paper}/summary").status_code == 409
    other = db.scalar(insert(User).values(display_name="Other").returning(User.id))
    db.execute(update(Document).values(user_id=other))
    for method in (client.get, client.post):
        assert method(f"{DOCUMENTS}/{paper}/summary").status_code == 404
