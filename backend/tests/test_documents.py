import asyncio
import io
from contextlib import suppress

import pytest
from sqlalchemy import insert, select, update

from app.adapters import files, search_index
from app.adapters.database import Document, User
from app.api import documents as api
from app.services import documents

DOCUMENTS = "/api/v1/documents"
PDF = b"%PDF-1.7 Hello"


@pytest.fixture(autouse=True)
def empty_library(db):
    yield
    with suppress(files.client.exceptions.NoSuchBucket):  # before the first upload
        for item in files.client.list_objects_v2(Bucket="athena-test").get("Contents", []):
            files.delete(item["Key"])
    search_index.client.delete_collection("athena-test")


def upload(client, content=PDF, name="book.pdf"):
    return client.post(DOCUMENTS, files={"file": (name, content)})


def stored():
    """Return the content of all files in the storage."""
    objects = files.client.list_objects_v2(Bucket="athena-test").get("Contents", [])
    return [
        files.client.get_object(Bucket="athena-test", Key=item["Key"])["Body"].read()
        for item in objects
    ]


def test_uploads_lists_and_deletes_a_pdf(client):
    response = upload(client, name="../../मेरी book.pdf")
    document = response.json()

    assert response.status_code == 201
    assert set(document) == {
        "id", "title", "author", "reading_status", "file_size", "created_at", "status",
        "error_message", "page_count", "current_page", "read_at", "structure_source", "sections",
    }
    assert (document["title"], document["author"], document["reading_status"]) == ("मेरी book", "", "wishlist")
    assert document["file_size"] == 14
    assert client.get(DOCUMENTS).json() == [document]
    assert stored() == [PDF]

    assert client.delete(f"{DOCUMENTS}/{document['id']}").status_code == 204
    assert client.delete(f"{DOCUMENTS}/{document['id']}").status_code == 404
    assert client.get(DOCUMENTS).json() == []
    assert stored() == []


def test_large_pdf_is_saved_completely(client):
    content = PDF + bytes(range(256)) * 20_000  # 5 MB, so it goes through a temporary file

    assert upload(client, content).status_code == 201
    assert stored() == [content]


def test_same_file_is_saved_once(client):
    first = upload(client)
    again = upload(client, name="other name.pdf")

    assert (again.status_code, again.json()) == (200, first.json())
    assert len(stored()) == 1


def test_same_file_twice_at_the_same_time_is_saved_once(client):
    async def both():
        return await asyncio.gather(
            *(documents.add(1, "a.pdf", len(PDF), io.BytesIO(PDF)) for _ in range(2))
        )

    (first, first_new), (second, second_new) = asyncio.run(both())

    assert first.id == second.id
    assert sorted([first_new, second_new]) == [False, True]
    assert stored() == [PDF]


@pytest.mark.parametrize("content", [b"", b"Hello", b"x" * 2000 + PDF])
def test_rejects_a_file_that_is_not_a_pdf(client, content):
    assert upload(client, content).status_code == 415
    assert client.get(DOCUMENTS).json() == []


def test_rejects_a_file_that_is_too_large(client):
    assert upload(client, PDF + bytes(api.MAX_UPLOAD_BYTES)).status_code == 413
    assert stored() == []


def test_cannot_use_a_document_of_another_user(client, db):
    document_id = upload(client).json()["id"]
    other = db.scalar(insert(User).values(display_name="Other").returning(User.id))
    db.execute(update(Document).values(user_id=other))

    assert client.get(DOCUMENTS).json() == []
    url = f"{DOCUMENTS}/{document_id}"
    assert client.delete(url).status_code == 404
    assert client.get(f"{url}/file").status_code == 404
    assert client.get(f"{url}/cover").status_code == 404
    assert client.patch(url, json={"title": "Mine"}).status_code == 404
    assert client.put(f"{url}/file", files={"file": ("a.pdf", PDF + b"2")}).status_code == 404
    assert stored() == [PDF]
    assert upload(client).status_code == 201  # the other user's copy stays secret


def test_document_stays_when_the_storage_is_down(client, db, monkeypatch):
    document_id = upload(client).json()["id"]
    broken = files.boto3.client(
        "s3", endpoint_url="http://localhost:1", region_name="us-east-1",
        aws_access_key_id="a", aws_secret_access_key="b",
        config=files.Config(retries={"max_attempts": 0}),
    )
    with monkeypatch.context() as patch:
        patch.setattr(files, "client", broken)
        assert client.delete(f"{DOCUMENTS}/{document_id}").status_code == 503
        assert upload(client, PDF + b"2").status_code == 503

    assert db.scalars(select(Document.id)).all() == [document_id]
    assert client.delete(f"{DOCUMENTS}/{document_id}").status_code == 204


def test_wishlist_book_gets_its_pdf_later(client, db):
    book = client.post(f"{DOCUMENTS}/wishlist", json={"title": " Dune ", "author": "Frank Herbert"}).json()
    url = f"{DOCUMENTS}/{book['id']}"
    assert (book["title"], book["author"], book["status"], book["file_size"]) == ("Dune", "Frank Herbert", "no_file", None)
    assert client.get(f"{url}/file").status_code == 404
    assert not asyncio.run(documents.ingestion.process_next())  # nothing to read
    assert client.put(f"{url}/file", files={"file": ("a.pdf", b"Hello")}).status_code == 415

    added = client.put(f"{url}/file", files={"file": ("scan-1.pdf", PDF)}).json()
    assert (added["id"], added["title"], added["status"]) == (book["id"], "Dune", "uploaded")
    again = client.put(f"{url}/file", files={"file": ("b.pdf", PDF + b"2")})
    assert again.status_code == 409
    assert stored() == [PDF]

    other = client.post(f"{DOCUMENTS}/wishlist", json={"title": "Other"}).json()
    same = client.put(f"{DOCUMENTS}/{other['id']}/file", files={"file": ("a.pdf", PDF)})
    assert same.json()["id"] == book["id"]
    assert client.delete(f"{DOCUMENTS}/{other['id']}").status_code == 204
    assert client.delete(url).status_code == 204
    assert stored() == []


def test_changes_a_book(client):
    url = f"{DOCUMENTS}/{upload(client).json()['id']}"
    assert client.patch(url, json={"reading_status": "ongoing"}).json()["title"] == "book"
    changed = client.patch(url, json={"title": "Dune", "author": "Frank Herbert"}).json()
    assert (changed["title"], changed["author"], changed["reading_status"]) == ("Dune", "Frank Herbert", "ongoing")
    for wrong in ({"title": " "}, {"title": None}, {"title": "a\nb"}, {"title": "x" * 301}, {"reading_status": "lost"}):
        assert client.patch(url, json=wrong).status_code == 422
    assert client.get(DOCUMENTS).json() == [changed]


def test_remembers_the_page(client):
    url = f"{DOCUMENTS}/{upload(client).json()['id']}"
    book = client.patch(url, json={"title": "Dune"}).json()
    assert (book["current_page"], book["read_at"]) == (None, None)
    book = client.patch(url, json={"current_page": 80}).json()
    assert book["current_page"] == 80 and book["read_at"]
    for wrong in (0, None, 100_001):
        assert client.patch(url, json={"current_page": wrong}).status_code == 422


def test_shows_the_pdf(client):
    content = PDF + bytes(range(256)) * 10_000
    response = client.get(f"{DOCUMENTS}/{upload(client, content).json()['id']}/file")
    assert response.content == content
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("name", ["---.pdf", ".pdf", ""])
def test_every_book_has_a_title(name):
    assert documents.ingestion.file_title(name)
