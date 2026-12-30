import asyncio
import struct
import sys
import zlib

import pytest
from sqlalchemy import select, update

from app.adapters import files
from app.adapters.database import Chunk, Document, Section
from app.main import app
from app.services import documents
from app.services.knowledge import extract, ingestion
from test_documents import DOCUMENTS, empty_library, stored, upload  # noqa: F401


def make_pdf(pages, outline=(), info=""):
    """Build a PDF. A page is a list of (size, text). The outline is a list of (title, page)."""
    first_page, first_mark = 4, 4 + 2 * len(pages)
    objects = [
        f"<</Type/Catalog/Pages 2 0 R{f'/Outlines {first_mark} 0 R' if outline else ''}>>",
        f"<</Type/Pages/Count {len(pages)}/Kids[{' '.join(f'{first_page + 2 * i} 0 R' for i in range(len(pages)))}]>>",
        "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ]
    for i, lines in enumerate(pages):
        content = "BT 50 750 Td " + " ".join(f"/F {size} Tf ({text}) Tj 0 -30 Td" for size, text in lines) + " ET"
        objects += [
            f"<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Resources<</Font<</F 3 0 R>>>>/Contents {first_page + 2 * i + 1} 0 R>>",
            f"<</Length {len(content)}>>stream\n{content}\nendstream",
        ]
    if outline:
        last = first_mark + len(outline)
        objects.append(f"<</Type/Outlines/First {first_mark + 1} 0 R/Last {last} 0 R/Count {len(outline)}>>")
        for i, (title, page) in enumerate(outline, first_mark + 1):
            following = f"/Next {i + 1} 0 R" if i < last else ""
            objects.append(
                f"<</Title({title})/Parent {first_mark} 0 R{following}/Dest[{first_page + 2 * (page - 1)} 0 R/Fit]>>"
            )
    objects.append(f"<<{info}>>")
    body, offsets = b"%PDF-1.7\n", []
    for number, item in enumerate(objects, 1):
        offsets.append(len(body))
        body += f"{number} 0 obj{item}endobj\n".encode()
    table = "".join(f"{offset:010} 00000 n \n" for offset in offsets)
    size = len(objects) + 1
    return body + (
        f"xref\n0 {size}\n0000000000 65535 f \n{table}trailer<</Size {size}/Root 1 0 R/Info {size - 1} 0 R>>\nstartxref\n{len(body)}\n%%EOF"
    ).encode()


TEXT = [(10, "This is normal text in a book.")] * 3
BOOK = make_pdf([TEXT, [(20, "Loops"), *TEXT], TEXT, [(20, "Lists"), *TEXT]], [("Loops", 2), ("Lists", 4)])


def process(client, content):
    upload(client, content)
    while asyncio.run(ingestion.process_next()):
        pass
    return client.get(DOCUMENTS).json()[0]


def test_reads_a_book_into_chapters_and_chunks(client, db):
    assert upload(client, BOOK).json()["status"] == "uploaded"
    document = process(client, BOOK)

    assert (document["status"], document["error_message"]) == ("ready", None)
    assert (document["page_count"], document["structure_source"]) == (4, "outline")
    assert document["sections"] == [
        {"title": "Loops", "page_start": 2, "page_end": 3},
        {"title": "Lists", "page_start": 4, "page_end": 4},
    ]
    chunks = db.execute(
        select(Chunk.chunk_index, Chunk.page_start, Chunk.page_end, Section.title)
        .join(Section, isouter=True)
        .order_by(Chunk.chunk_index)
    ).all()
    assert chunks == [(0, 1, 1, None), (1, 2, 3, "Loops"), (2, 4, 4, "Lists")]
    assert db.scalar(select(Chunk.text).where(Chunk.chunk_index == 2)).startswith("book > Lists\nLists\nThis is")

    client.delete(f"{DOCUMENTS}/{document['id']}")
    assert db.execute(select(Section.id).union(select(Chunk.id))).all() == []


def test_finds_chapters_by_large_text(client):
    document = process(client, make_pdf([[(14, "Loops"), *TEXT], TEXT, [(14, "Lists and"), (14, "tuples"), *TEXT]]))

    assert document["structure_source"] == "headings"
    assert [(s["title"], s["page_start"]) for s in document["sections"]] == [("Loops", 1), ("Lists and tuples", 3)]


def test_book_without_chapters_is_ready(client):
    document = process(client, make_pdf([TEXT, TEXT]))

    assert (document["status"], document["structure_source"], document["sections"]) == ("ready", None, [])


@pytest.mark.parametrize(
    "content, reason",
    [
        (b"%PDF-1.7 Hello", "damaged"),
        (make_pdf([[], [], TEXT]), "scanned"),
        (make_pdf([[]]), "scanned"),
    ],
)
def test_explains_why_a_pdf_failed(client, content, reason):
    document = process(client, content)

    assert document["status"] == "failed"
    assert reason in document["error_message"]


class Bookmark:
    def __init__(self, level, title, page):
        self.level, self.title, self.page = level, title, page

    def get_title(self):
        return self.title

    def get_dest(self):
        return self

    def get_index(self):
        return self.page - 1


@pytest.mark.parametrize(
    "marks",
    [
        [(0, "One", 1), (1, "Detail", 2), (0, "Two", 3)],
        [(0, "The Book", 1), (1, "One", 1), (2, "Detail", 2), (1, "Two", 3)],
    ],
)
def test_outline_gives_chapters_without_their_parts(marks):
    class Pdf:
        def get_toc(self):
            return [Bookmark(*mark) for mark in marks]

    assert extract._outline(Pdf()) == [("One", 1), ("Two", 3)]


def test_outline_with_parts_gives_the_chapters_inside():
    marks = [(0, "Preface", 1), (0, "Part I", 2), (1, "One", 3), (2, "Detail", 4), (0, "Index", 9), (1, "A", 9)]

    class Pdf:
        def get_toc(self):
            return [Bookmark(*mark) for mark in marks]

    assert extract._outline(Pdf()) == [("Preface", 1), ("Part I", 2), ("One", 3), ("Index", 9)]


def line(text, top, left=77, right=530, size=17, bold=False):
    return extract.Line(text, size, bold, left, right, top, top)


def test_lines_become_headings_and_paragraphs():
    pages = [
        [
            line("1.1 An apple can", 100, size=19, bold=True),
            line("change everything", 120, size=19, bold=True),
            line("A man saw an apple fall and", 150),
            line("asked why.", 170, right=150),
            line("The next idea starts here. It", 190),
            line("needs time\ufffe", 210),
        ],
        [
            line("consuming work.", 100),
            line("A paragraph with an indent and no", 120, left=90),
            line("space above it.", 140, right=200),
            line("1. First", 160, right=140),
            line("time for consuming", 200, right=200),
        ],
    ]

    assert [(b.text, b.page_start, b.page_end, b.heading) for b in extract.blocks(pages, [])] == [
        ("1.1 An apple can change everything", 1, 1, True),
        ("A man saw an apple fall and asked why.", 1, 1, False),
        ("The next idea starts here. It needs time-consuming work.", 1, 2, False),
        ("A paragraph with an indent and no space above it.", 2, 2, False),
        ("1. First", 2, 2, False),
        ("time for consuming", 2, 2, False),
    ]


def test_large_first_letter_is_not_a_heading():
    page = [line("T", 100, right=95, size=50), line("he story starts here and goes on", 100), line("to the end.", 120)]

    assert not any(block.heading for block in extract.blocks([page], []))


def test_page_numbers_and_headers_are_removed():
    pages = [
        [line(f"{n} My Book", 40), line("CHAPTER 1", 60, size=24), line(f"Text {n}.", 100 + n), line(str(n), 700)]
        for n in range(1, 4)
    ]
    pages.append([line("1933.", 100), line("It ended.", 120)])  # a number that belongs to the text

    text = "\n".join(block.text for block in extract.blocks(pages, []))
    assert "My Book" not in text and text.count("CHAPTER 1") == 3
    assert text.endswith("Text 3. 1933. It ended.")


def test_word_at_the_end_of_a_line_is_repaired():
    words = {"time", "consuming", "exam", "decision"}

    repaired = extract._join_words("time\ufffeconsuming exam\ufffe ple deci\ufffesion", words)
    assert repaired == "time-consuming example decision"


def test_chunks_follow_headings_and_chapters():
    def text(page, name, size):
        return extract.Block(f"{name} " + "x" * size, page, page)

    parts = [text(1, "a", 1500), text(1, "b", 300), text(2, "c", 1500)]
    title = extract.Block("Title", 3, 3, heading=True)
    chunks = extract.chunk([*parts, title, text(3, "d", 10), title, text(3, "e", 10), text(4, "f", 10)], [4])

    assert all(len(chunk["text"]) <= extract.CHUNK_CHARS for chunk in chunks)
    # The second chunk repeats the short paragraph "b".
    assert [[part[0] for part in chunk["text"].splitlines()] for chunk in chunks] == [
        ["a", "b"], ["b", "c"], ["T", "d"], ["T", "e"], ["f"],
    ]
    assert [(c["section"], c["page_start"], c["page_end"]) for c in chunks] == [
        (None, 1, 1), (None, 1, 2), (None, 3, 3), (None, 3, 3), (0, 4, 4),
    ]


def test_chunk_keeps_the_headings_that_it_belongs_to():
    def heading(text, size, page=1):
        return extract.Block(text, page, page, True, size)

    text = extract.Block("Text.", 1, 1)
    blocks = [
        heading("CHAPTER 8", 24), heading("DEEP DIVING", 34), text,
        heading("8.6 Farmers", 19), text, heading("Land Holding:", 19.1), text, heading("Markets:", 19), text,
        heading("8.7 Punjab", 19), text,
        extract.Block("Text without a heading.", 2, 2),
    ]

    assert [chunk["topics"] for chunk in extract.chunk(blocks, [1, 2])] == [
        ["DEEP DIVING"],
        ["DEEP DIVING", "8.6 Farmers"],
        ["DEEP DIVING", "8.6 Farmers", "Land Holding:"],
        ["DEEP DIVING", "8.6 Farmers", "Markets:"],
        ["DEEP DIVING", "8.7 Punjab"],
        [],
    ]


def test_parts_keep_the_path_and_all_text():
    text = "\n".join(["Book > Topic", "Heading", "One sentence. " * 80, "word " * 30, "x" * 1000])
    parts = [part.partition("\n") for part in ingestion._parts(text)]

    assert {path for path, *_ in parts} == {"Book > Topic"}
    assert all(0 < len(body) <= ingestion.PART_CHARS for *_, body in parts)
    assert "".join("".join(body.split()) for *_, body in parts) == "".join(text.partition("\n")[2].split())


def test_path_shows_book_chapter_and_topic_once():
    path = ingestion._path("my good book", "8. Deep Diving", ["DEEP DIVING", "8.6 Farmers"])

    assert path == "my good book > 8. Deep Diving > 8.6 Farmers"
    assert ingestion._path("book", "", []) == "book"
    assert len(ingestion._path("book", "x" * 9000, [])) == 500


def test_long_paragraph_is_split_at_words():
    sentence = "A short sentence. "
    for text in (sentence * 300, "word " * 1000, "x" * 6000):
        chunks = extract.chunk([extract.Block(text.strip(), 1, 1)], [])

        assert all(len(chunk["text"]) <= extract.CHUNK_CHARS for chunk in chunks)
        assert "".join("".join(c["text"].split()) for c in chunks) == "".join(text.split())
        assert all(chunk["text"][-1] in ".dx" for chunk in chunks)


def test_text_is_safe_to_store():
    assert extract._clean("control\0 \ud800a") == "control a"


@pytest.mark.parametrize(
    "code, limit, reason",
    [("import os; os.abort()", 60, "could not read"), ("import time; time.sleep(60)", 1, "too long")],
)
def test_crash_or_endless_extraction_only_fails_the_document(client, monkeypatch, code, limit, reason):
    real = asyncio.create_subprocess_exec
    with monkeypatch.context() as patch:
        patch.setattr(ingestion, "TIME_LIMIT_SECONDS", limit)
        patch.setattr(
            asyncio, "create_subprocess_exec", lambda *_, **options: real(sys.executable, "-c", code, **options)
        )
        document = process(client, BOOK)
    assert (document["status"], reason in document["error_message"]) == ("failed", True)
    assert client.get("/health").status_code == 200

    path = f"{DOCUMENTS}/{document['id']}/retry"
    assert (client.post(path).status_code, client.post(path).status_code) == (204, 404)
    assert process(client, BOOK)["status"] == "ready"


def test_stops_after_three_attempts(client, db):
    upload(client, BOOK)
    db.execute(update(Document).values(status="processing", attempt_count=2))
    assert process(client, BOOK)["status"] == "ready"
    db.execute(update(Document).values(status="processing"))  # this was attempt 3
    assert process(client, BOOK)["status"] == "failed"


def test_can_process_the_same_document_again(client, db):
    process(client, BOOK)
    db.execute(update(Document).values(status="uploaded", attempt_count=0))
    assert process(client, BOOK)["status"] == "ready"
    assert len(db.execute(select(Chunk.id)).all()) == 3


def test_document_deleted_during_the_work_stays_deleted(client, db, monkeypatch):
    document_id = upload(client, BOOK).json()["id"]
    real = ingestion._extract

    async def delete_first(path):
        await documents.remove(1, document_id)
        return await real(path)

    monkeypatch.setattr(ingestion, "_extract", delete_first)
    assert asyncio.run(ingestion.process_next())
    assert client.get(DOCUMENTS).json() == []
    assert db.execute(select(Chunk.id)).all() == []


def test_missing_file_fails_the_document(client):
    upload(client, BOOK)
    for item in files.client.list_objects_v2(Bucket="athena-test")["Contents"]:
        files.delete(item["Key"])
    assert "missing" in process(client, BOOK)["error_message"]


def test_worker_starts_with_the_app_and_survives_an_error(client, monkeypatch):
    real, calls = ingestion.process_next, []

    async def fail_once():
        calls.append(1)
        if len(calls) == 1:
            raise OSError
        return await real()

    monkeypatch.setattr(ingestion, "process_next", fail_once)
    monkeypatch.setattr(ingestion, "RETRY_SECONDS", 0)
    with client:
        upload(client, BOOK)
        for _ in range(200):
            if client.get(DOCUMENTS).json()[0]["status"] == "ready":
                break
            client.portal.call(asyncio.sleep, 0.05)
        assert client.get(DOCUMENTS).json()[0]["status"] == "ready"
    assert stored() == [BOOK]


def test_cover_is_drawn_once_and_deleted_with_the_book(client, monkeypatch):
    cover = f"{DOCUMENTS}/{process(client, BOOK)['id']}/cover"
    response = client.get(cover)
    assert (response.status_code, response.headers["content-type"]) == (200, "image/png")
    assert response.headers["cache-control"] == "no-store"
    width, height = struct.unpack(">II", response.content[16:24])
    pixels = zlib.decompress(response.content[41:-16])
    assert (width, height, len(pixels)) == (360, 480, 480 * (360 * 3 + 1))
    assert pixels[1:4] == b"\xff\xff\xff" and min(pixels[1:1081 * 100]) < 100  # white paper, dark text

    monkeypatch.setattr(ingestion, "run_apart", None)  # a second drawing would fail
    assert client.get(cover).content == response.content
    assert len(stored()) == 2
    assert client.delete(cover.removesuffix("/cover")).status_code == 204
    assert (client.get(cover).status_code, stored()) == (404, [])


def test_book_without_a_readable_page_has_no_cover(client):
    broken = upload(client).json()["id"]
    wishlist = client.post(f"{DOCUMENTS}/wishlist", json={"title": "Later"}).json()["id"]
    assert [client.get(f"{DOCUMENTS}/{book}/cover").status_code for book in (broken, wishlist)] == [404, 404]
    assert len(stored()) == 1


def named(title, author):
    return make_pdf([[(10, "Loops in a book.")]], info=f"/Title({title})/Author({author})")


def test_uses_the_name_that_is_saved_in_the_pdf(client):
    book = process(client, named("The Habit Book", "Asha Rao"))
    assert (book["title"], book["author"]) == ("The Habit Book", "Asha Rao")

    for junk in ("Microsoft Word - draft", "final.docx", "untitled", "978-1", "x" * 400):
        book = process(client, named(junk, "Unknown"))
        assert (book["title"], book["author"]) == ("book", "")


def test_keeps_the_name_that_the_user_wrote(client):
    content = named("The Habit Book", "Asha Rao")
    book = upload(client, content).json()
    client.patch(f"{DOCUMENTS}/{book['id']}", json={"title": "Mine"})
    assert process(client, content)["title"] == "Mine"
