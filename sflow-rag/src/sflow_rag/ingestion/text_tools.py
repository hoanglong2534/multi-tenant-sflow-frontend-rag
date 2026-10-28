"""Công cụ chữ dùng chung khi bóc tách: giải mã tệp chữ không rõ mã hoá, làm sạch một dòng, gộp khoảng trắng."""

import codecs
import unicodedata

from charset_normalizer import from_bytes

UNICODE_BOMS: tuple[tuple[bytes, str], ...] = (
    (codecs.BOM_UTF8, "utf-8-sig"),
    (codecs.BOM_UTF32_LE, "utf-32"),
    (codecs.BOM_UTF32_BE, "utf-32"),
    (codecs.BOM_UTF16_LE, "utf-16"),
    (codecs.BOM_UTF16_BE, "utf-16"),
)
"""Dấu BOM đầu tệp và mã hoá tương ứng. UTF-32 LE đứng trước UTF-16 LE vì BOM của nó bắt đầu bằng BOM của UTF-16 LE."""

MAX_CONTROL_RATIO = 0.01
"""Tỷ lệ ký tự điều khiển tối đa trong chữ đã giải mã; nhiều hơn là dữ liệu nhị phân."""

ALLOWED_CONTROLS = frozenset("\n\r\t\f")
"""Ký tự điều khiển có thể có trong tệp chữ thật."""


def decode_text(content: bytes) -> str | None:
    """Giải mã tệp chữ: theo BOM nếu có, rồi thử UTF-8, cuối cùng để thư viện dò mã hoá.

    Trả `None` khi nội dung là dữ liệu nhị phân (có byte 0 mà không có BOM, hoặc giải mã ra nhiều ký tự điều khiển).
    """
    text = _decode(content)
    if text is None or _control_ratio(text) > MAX_CONTROL_RATIO:
        return None
    return text


def _decode(content: bytes) -> str | None:
    for bom, encoding in UNICODE_BOMS:
        if content.startswith(bom):
            try:
                return content.decode(encoding)
            except UnicodeDecodeError:
                return None
    if b"\x00" in content:
        return None
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        pass  # không phải UTF-8 — để thư viện dò các mã hoá cũ như Windows-1258
    best = from_bytes(content).best()
    return None if best is None else str(best)


def _control_ratio(text: str) -> float:
    if not text:
        return 0.0
    controls = sum(1 for char in text if unicodedata.category(char) == "Cc" and char not in ALLOWED_CONTROLS)
    return controls / len(text)


def clean_line(line: str) -> str:
    """Bỏ ký tự điều khiển và ký tự riêng của phông (gạch đầu dòng của PDF hay bóc thành ký tự lạ), gộp khoảng trắng."""
    kept = [char for char in line if unicodedata.category(char) not in ("Cc", "Co", "Cf")]
    return normalize_spaces("".join(kept))


def normalize_spaces(text: str) -> str:
    """Gộp mọi khoảng trắng liên tiếp, kể cả xuống dòng, thành một dấu cách."""
    return " ".join(text.split())


def strip_accents(text: str) -> str:
    """Chữ viết thường, bỏ dấu tiếng Việt (cả "đ") — để so mẫu không phụ thuộc người gõ có dấu hay không."""
    decomposed = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(char for char in decomposed if unicodedata.category(char) != "Mn")
