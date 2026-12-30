"""Read one PDF and print its chapters and chunks as JSON.

Run this as its own process: a bad PDF can crash the PDF library or use too much memory.
"""

import ctypes
import json
import re
import resource
import sys
import textwrap
from bisect import bisect_right
from collections import Counter
from dataclasses import dataclass
from statistics import median

import pypdfium2
from pypdfium2.raw import FPDF_ERR_PASSWORD, FPDFText_GetFontInfo

MAX_PAGES = 2000
MAX_MEMORY_BYTES = 2 * 1024**3
# About 650 and 100 tokens of English. Characters need no tokenizer, and stay below the
# embedding limit of 8,191 tokens in every language.
CHUNK_CHARS = 2600
OVERLAP_CHARS = 400


class Unreadable(Exception):
    """The message is for the user."""


@dataclass
class Line:
    text: str
    size: float
    bold: bool
    left: float
    right: float
    top: float  # the position of the first character, measured from the top of the page
    bottom: float  # the position of the last character


@dataclass
class Block:
    """A heading or a paragraph."""

    text: str
    page_start: int
    page_end: int
    heading: bool = False
    size: float = 0  # of the text. It shows which headings are inside another one.


def read(path: str) -> dict:
    try:
        pdf = pypdfium2.PdfDocument(path)
    except pypdfium2.PdfiumError as error:
        if error.err_code == FPDF_ERR_PASSWORD:
            raise Unreadable("This PDF is protected with a password.") from None
        raise Unreadable("This PDF is damaged.") from None
    if len(pdf) > MAX_PAGES:
        raise Unreadable(f"This PDF has more than {MAX_PAGES:,} pages.")

    pages = [_lines(page) for page in pdf]
    if sum(map(bool, pages)) * 2 < len(pages) or not any(pages):
        raise Unreadable("Most pages have no text. Xinra cannot read scanned pages yet.")

    source, starts = "outline", _outline(pdf)
    if not _valid(starts, len(pdf)):
        source, starts = "headings", _headings(pages)
    if not _valid(starts, len(pdf)):
        source, starts = None, []
    section_starts = [page for _, page in starts]
    return {
        "title": _about(pdf, "Title"),
        "author": _about(pdf, "Author"),
        "page_count": len(pdf),
        "structure_source": source,
        "sections": [
            {"title": title, "page_start": page, "page_end": max(page, end - 1)}
            for (title, page), (_, end) in zip(starts, [*starts[1:], ("", len(pdf) + 1)])
        ],
        "chunks": chunk(blocks(pages, section_starts), section_starts),
    }


def _about(pdf: pypdfium2.PdfDocument, key: str) -> str:
    """Return the title or the author that is saved in the PDF, or "" if a program wrote it."""
    text = " ".join(_clean(pdf.get_metadata_value(key)).replace("\x7f", "").split())
    junk = r"microsoft word|(untitled|unknown)\W*\d*$|.*\.(docx?|pdf|indd|qxd|tex|dvi)$|[^a-z]*$"
    is_junk = len(text) > 300 or (text.isascii() and re.match(junk, text, re.IGNORECASE))
    return "" if is_junk else text


def _clean(text: str) -> str:
    # PostgreSQL cannot store a zero character or half of a surrogate pair.
    return re.sub("[\x00-\x08\x0b-\x1f\ud800-\udfff]", "", text)


def _lines(page: pypdfium2.PdfPage) -> list[Line]:
    textpage, height = page.get_textpage(), page.get_height()
    position, lines = 0, []
    for raw in textpage.get_text_range().split("\r\n"):
        if text := _clean(raw).strip():
            first = position + len(raw) - len(raw.lstrip())
            last = position + len(raw.rstrip()) - 1
            left, low, _, high = _box(textpage, first)
            _, last_low, right, last_high = _box(textpage, last)
            size = round(min(high - low, last_high - last_low), 1)
            bold = _bold(textpage, first) and _bold(textpage, last)
            lines.append(Line(text, size, bold, left, right, height - low, height - last_low))
        position += len(raw) + 2
    return lines


def _box(textpage: pypdfium2.PdfTextPage, index: int) -> tuple[float, float, float, float]:
    try:
        return textpage.get_charbox(index, loose=True)
    except pypdfium2.PdfiumError:
        return 0, 0, 0, 0


def _bold(textpage: pypdfium2.PdfTextPage, index: int) -> bool:
    name, flags = ctypes.create_string_buffer(256), ctypes.c_int()
    FPDFText_GetFontInfo(textpage.raw, index, name, len(name), flags)
    return bool(re.search(rb"bold|black|heavy", name.value, re.IGNORECASE))


def _valid(starts: list[tuple[str, int]], page_count: int) -> bool:
    pages = [page for _, page in starts]
    return len(pages) >= 2 and pages == sorted(pages) and 1 <= pages[0] and pages[-1] <= page_count


def _outline(pdf: pypdfium2.PdfDocument) -> list[tuple[str, int]]:
    """Return the title and first page of each chapter in the bookmarks."""
    entries = []
    for bookmark in pdf.get_toc():
        target = bookmark.get_dest()
        index = target.get_index() if target else None
        title = " ".join(_clean(bookmark.get_title()).split())
        if index is not None and title:
            entries.append((bookmark.level, title, index + 1))
    if sum(level == 0 for level, *_ in entries) == 1:  # only the book title is at the top
        entries = [(level - 1, title, page) for level, title, page in entries if level > 0]

    chapters, chapter_level = [], 0
    for level, title, page in entries:
        if level == 0:
            chapter_level = 0
        if level <= chapter_level:
            chapters.append((title, page))
            if re.match(r"part\b", title, re.IGNORECASE):  # the chapters are one level below
                chapter_level = level + 1
    return chapters


def _body_size(pages: list[list[Line]]) -> float:
    sizes = Counter()
    for line in (line for page in pages for line in page):
        sizes[line.size] += len(line.text)
    return sizes.most_common(1)[0][0]


def _headings(pages: list[list[Line]]) -> list[tuple[str, int]]:
    """Return the pages that start with large text. Use the most common large size as the limit."""
    body = _body_size(pages)
    large = Counter(round(page[0].size) for page in pages if page and page[0].size >= 1.3 * body)
    if not large:
        return []
    limit = large.most_common(1)[0][0] - 1
    starts = []
    for number, page in enumerate(pages, 1):
        title = []
        for line in page[:4]:  # a title can have more than one line
            if line.size < limit:
                break
            title.append(line.text.replace("\ufffe", "-"))
        if title:
            starts.append((" ".join(title), number))
    return starts


def blocks(pages: list[list[Line]], section_starts: list[int]) -> list[Block]:
    """Join the lines into headings and paragraphs. Leave out page numbers and page headers.

    A paragraph can continue on the next page, but not in the next chapter.
    """
    body = _body_size(pages)
    pages = _without_page_headers(pages, body)
    filled = [page for page in pages if page]
    if not filled:
        return []
    width = median(
        max(line.right for line in page) - min(line.left for line in page) for page in filled
    )
    steps = [b.top - a.bottom for page in pages for a, b in zip(page, page[1:]) if b.top > a.bottom]
    step = median(steps) if steps else 0

    result, previous, previous_page = [], None, 0
    for number, page in enumerate(pages, 1):
        margin = Counter(round(line.left) for line in page).most_common(1)[0][0] if page else 0
        for line in page:
            # One character is a symbol, or the large first letter of a chapter.
            heading = len(line.text) > 1 and (
                line.size >= 1.15 * body or (line.bold and line.size >= 0.98 * body)
            )
            if not previous or (number != previous_page and number in section_starts):
                new = True
            elif previous.text.endswith("\ufffe"):  # the word continues
                new = False
            elif heading or result[-1].heading:
                same_style = heading == result[-1].heading and abs(line.size - previous.size) < 1
                new = not same_style or (
                    number == previous_page and line.top - previous.bottom > 1.5 * line.size
                )
            else:
                ended = re.search(r"[.!?:…][\"'”’)]*$", previous.text)
                new = bool(
                    # Code, lists, and the last line of a paragraph end before the right margin.
                    previous.right < previous_margin + 0.75 * width
                    or (number == previous_page and line.top - previous.bottom > 1.2 * step)
                    or (ended and line.left > margin + 4)
                    or re.match(r"(\d{1,2}[.)]|[•●▪■])\s", line.text)
                )
            if new:
                result.append(Block(line.text, number, number, heading, line.size))
            else:
                result[-1].text += " " + line.text
                result[-1].page_end = number
            previous, previous_page, previous_margin = line, number, margin

    complete = re.sub("\\w*\ufffe\\s*\\w*", " ", " ".join(block.text for block in result))
    words = set(re.findall(r"\w+", complete.lower()))
    for block in result:
        block.text = _join_words(block.text, words)
        block.heading = block.heading and len(block.text) <= 200  # longer is bold text
    return result


def _without_page_headers(pages: list[list[Line]], body: float) -> list[list[Line]]:
    """Remove page numbers and page headers: the first or last line of a page, if three pages
    have the same small text at the same height. The page number itself can be different."""

    def place(line: Line) -> tuple[str, int]:
        text = re.sub(r"^[\divxlc]+\b|\b[\divxlc]+$", "", line.text.lower())
        return text.strip(" .|-–—•"), round(line.top)

    repeated = Counter(
        found for page in pages if page for found in {place(page[0]), place(page[-1])}
    )

    def keep(line: Line) -> bool:
        return line.size >= 1.15 * body or repeated[place(line)] < 3

    kept = []
    for page in pages:
        page = page[1:] if page and not keep(page[0]) else page
        kept.append(page[:-1] if page and not keep(page[-1]) else page)
    return kept


def _join_words(text: str, words: set[str]) -> str:
    """Repair words with a hyphen at the end of a line, which PDFium marks with U+FFFE.

    "exam-ple" loses the hyphen. "time-consuming" keeps it, because the book also has
    both parts as separate words.
    """

    def repair(match: re.Match) -> str:
        first, second = match.groups()
        both = {first.lower(), second.lower()} <= words
        return first + ("-" if both and (first + second).lower() not in words else "") + second

    return re.sub("(\\w*)\ufffe\\s*(\\w*)", repair, text)


def chunk(blocks: list[Block], section_starts: list[int]) -> list[dict]:
    """Group the blocks. A new heading starts a new chunk, and so does a new chapter.

    The topics of a chunk are its heading, and the larger headings that it belongs to.
    """
    chunks, current, current_section = [], [], None
    topics: list[Block] = []

    def size() -> int:
        return sum(len(block.text) + 1 for block in current)

    def save() -> None:
        if current:
            chunks.append(
                {
                    "section": current_section,
                    "topics": [topic.text for topic in topics],
                    "page_start": current[0].page_start,
                    "page_end": current[-1].page_end,
                    "text": "\n".join(block.text for block in current),
                }
            )

    for block in blocks:
        section = bisect_right(section_starts, block.page_start) - 1
        section = None if section < 0 else section
        if section != current_section or (block.heading and any(not b.heading for b in current)):
            save()
            if section != current_section:
                topics.clear()
            current, current_section = [], section
        if block.heading:
            while topics and _level(topics[-1]) >= _level(block):
                topics.pop()
            topics.append(block)
        for text in split(block.text, CHUNK_CHARS):
            part = Block(text, block.page_start, block.page_end, block.heading)
            if size() + len(part.text) > CHUNK_CHARS:
                save()
                # Repeat the last paragraphs, so the next chunk does not start without context.
                while current and (
                    size() > OVERLAP_CHARS or size() + len(part.text) > CHUNK_CHARS
                ):
                    current.pop(0)
            current.append(part)
    save()
    return chunks


def _level(heading: Block) -> tuple[int, bool]:
    # In a book with numbers, a heading without one belongs to the numbered heading before it.
    return -round(heading.size), not heading.text[0].isdigit()


def split(text: str, limit: int) -> list[str]:
    """Split a paragraph that is longer than the limit at its sentences."""
    if len(text) <= limit:
        return [text]
    parts = [""]
    for sentence in re.split(r"(?<=[.!?…”])\s+", text):
        for piece in textwrap.wrap(sentence, limit):  # a sentence can be too long, too
            if len(parts[-1]) + len(piece) + 1 > limit:
                parts.append("")
            parts[-1] += " " * bool(parts[-1]) + piece
    return [part for part in parts if part]


if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_AS, (MAX_MEMORY_BYTES, MAX_MEMORY_BYTES))
    try:
        result = read(sys.argv[1])
    except Unreadable as error:
        result = {"error": str(error)}
    json.dump(result, sys.stdout)
