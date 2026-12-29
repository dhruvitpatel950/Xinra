"""Draw the first page of one PDF, and write it as a PNG image to the output.

Run this as its own process, for the same reason as extract.py.
"""

import resource
import struct
import sys
import zlib

import pypdfium2

from app.services.knowledge.extract import MAX_MEMORY_BYTES

WIDTH, HEIGHT = 360, 540  # the largest size, two times the size on the shelf


def draw(path: str) -> bytes:
    page = pypdfium2.PdfDocument(path)[0]
    width, height = page.get_size()
    bitmap = page.render(scale=min(WIDTH / width, HEIGHT / height), rev_byteorder=True)
    return _png(bitmap.width, bitmap.height, bitmap.stride, bytes(bitmap.buffer))


def _png(width: int, height: int, stride: int, pixels: bytes) -> bytes:
    """Write red, green, and blue bytes as a PNG. This saves an image library."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    rows = b"".join(b"\0" + pixels[y * stride : y * stride + width * 3] for y in range(height))
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)  # 8 bits for each color, no alpha
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_AS, (MAX_MEMORY_BYTES, MAX_MEMORY_BYTES))
    sys.stdout.buffer.write(draw(sys.argv[1]))
