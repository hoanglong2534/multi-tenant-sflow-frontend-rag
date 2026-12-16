"""Công cụ chữ dùng chung khi bóc tách: giải mã tệp chữ không rõ mã hoá, làm sạch một dòng, gộp khoảng trắng, rút tên
tài liệu đem ghép vào chữ nhúng."""

import codecs
import re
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
    """Bỏ ký tự điều khiển và ký tự riêng của phông (gạch đầu dòng của PDF hay bóc thành ký tự lạ), gộp khoảng trắng,
    đưa chữ tổ hợp (dấu gõ tách khỏi chữ, hay gặp ở tệp soạn trên macOS hoặc chép từ web) về dạng dựng sẵn — để chữ
    người dùng gõ khi tìm và khi hỏi khớp được với chữ trong tài liệu.

    Tab và xuống dòng (ô bảng nhiều đoạn, ngắt dòng trong đoạn văn, ô bảng tính Alt+Enter) thành dấu cách chứ không bị
    bỏ — bỏ đi thì chữ hai bên dính liền, như "07 tuần" và "29/6" thành "07 tuần29/6"."""
    kept = [_kept_char(char) for char in line]
    return normalize_spaces(unicodedata.normalize("NFC", "".join(kept)))


def _kept_char(char: str) -> str:
    """Ký tự giữ lại khi làm sạch: khoảng trắng nào cũng thành dấu cách, ký tự điều khiển khác thành chuỗi rỗng."""
    if char.isspace():
        return " "
    if unicodedata.category(char) in ("Cc", "Co", "Cf"):
        return ""
    return char


def normalize_spaces(text: str) -> str:
    """Gộp mọi khoảng trắng liên tiếp, kể cả xuống dòng, thành một dấu cách."""
    return " ".join(text.split())


TITLE_NOTE = re.compile(r"[\(\[][^\)\]]*[\)\]]")
"""Phần trong ngoặc tròn, ngoặc vuông của tên tài liệu — thường là ghi chú (phạm vi, phiên bản), không phải nội dung."""

TITLE_DATE = re.compile(
    r"\b(?:\d{1,2}/\d{1,2}(?:/\d{2,4})?|\d{1,2}[.-]\d{1,2}[.-]\d{4}|\d{4}[/.-]\d{1,2}[/.-]\d{1,2})\b"
)
"""Ngày tháng trong tên tài liệu: `23/11`, `23/11/2026`, `23.11.2026`, `23-11-2026`, `2026-11-23`. Năm đứng riêng
("Quy chế 2026") và số mục ("Quy trình 2.1") được giữ."""

TITLE_EDGE_MARKS = " -–—,;:·|"
"""Dấu còn sót ở hai đầu tên sau khi bỏ ghi chú."""


def embedding_title(document_name: str) -> str:
    """Tên tài liệu đem ghép vào chữ nhúng: bỏ phần trong ngoặc và ngày tháng. Đuôi ghi chú như
    "(vai Trưởng phòng) 23/11" kéo độ giống giữa câu hỏi và đoạn xuống dưới ngưỡng có căn cứ, dù đoạn trả lời được câu
    hỏi. Tên hiển thị và trích dẫn vẫn dùng tên đầy đủ. Bỏ xong không còn chữ nào thì giữ tên gốc.

    Ví dụ: "Quy chế lương thưởng (vai Trưởng phòng) 23/11" → "Quy chế lương thưởng".
    """
    without_notes = TITLE_NOTE.sub(" ", document_name)
    without_dates = TITLE_DATE.sub(" ", without_notes)
    cleaned = " ".join(without_dates.split()).strip(TITLE_EDGE_MARKS)
    return cleaned or document_name.strip()
