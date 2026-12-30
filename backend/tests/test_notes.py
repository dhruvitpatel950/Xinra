from sqlalchemy import insert, select, update

from app.adapters.database import Document, Note, User
from test_documents import DOCUMENTS, empty_library, upload  # noqa: F401


def test_writes_changes_and_deletes_notes(client, db):
    book = client.post(f"{DOCUMENTS}/wishlist", json={"title": "Dune"}).json()["id"]  # a paper book
    url = f"{DOCUMENTS}/{book}/notes"
    late = client.post(url, json={"text": " Late\n\nmore ", "page": 40}).json()
    early = client.post(url, json={"text": "Early", "page": 3}).json()
    general = client.post(url, json={"text": "नोट"}).json()
    assert late["text"] == "Late\n\nmore" and general["page"] is None
    assert client.get(url).json() == [general, early, late]

    assert client.put(f"{url}/{late['id']}", json={"text": "Now first", "page": None}).status_code == 204
    assert [note["text"] for note in client.get(url).json()] == ["Now first", "नोट", "Early"]
    assert client.delete(f"{url}/{early['id']}").status_code == 204
    assert client.delete(f"{url}/{early['id']}").status_code == 404
    for wrong in ({"text": " "}, {"text": "x" * 20_001}, {"text": "a\0"}, {"text": "a", "page": 0}):
        assert client.post(url, json=wrong).status_code == 422
    assert len(client.get(url).json()) == 2

    client.delete(f"{DOCUMENTS}/{book}")
    assert db.scalar(select(Note.id)) is None


def test_cannot_use_notes_of_another_user(client, db):
    book = upload(client).json()["id"]
    url = f"{DOCUMENTS}/{book}/notes"
    note = client.post(url, json={"text": "Secret"}).json()["id"]
    mine = client.post(f"{DOCUMENTS}/wishlist", json={"title": "Mine"}).json()["id"]
    other = db.scalar(insert(User).values(display_name="Other").returning(User.id))
    db.execute(update(Document).where(Document.id == book).values(user_id=other))

    assert client.get(url).status_code == 404
    assert client.post(url, json={"text": "New"}).status_code == 404
    for address in (f"{url}/{note}", f"{DOCUMENTS}/{mine}/notes/{note}"):
        assert client.put(address, json={"text": "Changed"}).status_code == 404
        assert client.delete(address).status_code == 404
    assert db.scalars(select(Note.text)).all() == ["Secret"]


def test_returns_the_newest_note_of_all_books(client, db):
    assert client.get("/api/v1/notes/latest").json() is None
    books = [client.post(f"{DOCUMENTS}/wishlist", json={"title": title}).json()["id"] for title in ("Dune", "Emma")]
    for book, text in zip(books, ("Old", "New")):
        client.post(f"{DOCUMENTS}/{book}/notes", json={"text": text, "page": 3})
    latest = client.get("/api/v1/notes/latest").json()
    assert (latest["text"], latest["page"], latest["document"], latest["document_id"]) == ("New", 3, "Emma", books[1])

    other = db.scalar(insert(User).values(display_name="Other").returning(User.id))
    db.execute(update(Document).values(user_id=other))
    assert client.get("/api/v1/notes/latest").json() is None
