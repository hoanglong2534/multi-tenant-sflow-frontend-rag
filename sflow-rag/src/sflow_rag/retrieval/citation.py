"""Hậu kiểm trích dẫn của câu trả lời — hàm thuần.

Chỉ giữ dấu `[n]` trỏ đúng một đoạn đã cấp cho mô hình (1 ≤ n ≤ số đoạn), bỏ dấu ngoài khoảng, rồi đánh số lại liền
nhau theo thứ tự xuất hiện. Dấu nằm trong khối mã hay đoạn mã giữ nguyên chữ nhưng không tính là trích dẫn. Câu trả
lời không còn trích dẫn hợp lệ nào thì phía gọi thay bằng lời từ chối — ép bằng mã, không trông vào lời hứa của mô
hình.
"""

import re
from dataclasses import dataclass

CITATION = re.compile(r"\[(\d{1,3})\]")
"""Một dấu trích dẫn `[n]`."""

CODE_SPAN = re.compile(r"```.*?```|`[^`\n]*`", re.DOTALL)
"""Khối mã ba dấu huyền hoặc đoạn mã một dấu huyền."""

REPEATED_MARK = re.compile(r"(\[\d+\])(?:\s*\1)+")
"""Cùng một dấu lặp liền nhau, ví dụ `[1][1]`."""

SPACE_BEFORE_PUNCTUATION = re.compile(r"[ \t]+([.,;:!?)])")
"""Khoảng trắng còn lại trước dấu câu sau khi bỏ dấu sai."""

DOUBLE_SPACE = re.compile(r"(?<=\S)[ \t]{2,}(?=\S)")
"""Hai khoảng trắng trở lên giữa hai chữ — chỗ dấu sai vừa bị bỏ; thụt lề đầu dòng giữ nguyên."""


@dataclass(frozen=True)
class CheckedAnswer:
    """Câu trả lời sau hậu kiểm."""

    text: str
    """Nội dung đã bỏ dấu sai và đánh số lại."""
    cited: list[int]
    """Số thứ tự gốc (đếm từ 1, theo danh sách đoạn đã cấp) của các đoạn được trích, theo số mới `[1]`, `[2]`, …"""

    @property
    def has_citation(self) -> bool:
        """Còn ít nhất một trích dẫn hợp lệ."""
        return bool(self.cited)


def check_citations(text: str, chunk_count: int) -> CheckedAnswer:
    """Hậu kiểm dấu trích dẫn của `text` khi mô hình được cấp `chunk_count` đoạn."""
    renumber: dict[int, int] = {}

    def replace(match: re.Match[str]) -> str:
        original = int(match.group(1))
        if not 1 <= original <= chunk_count:
            return ""
        new_number = renumber.setdefault(original, len(renumber) + 1)
        return f"[{new_number}]"

    parts: list[str] = []
    position = 0
    for code in CODE_SPAN.finditer(text):
        parts.append(_tidy(CITATION.sub(replace, text[position : code.start()])))
        parts.append(code.group())
        position = code.end()
    parts.append(_tidy(CITATION.sub(replace, text[position:])))
    return CheckedAnswer(text="".join(parts).strip(), cited=list(renumber))


def _tidy(text: str) -> str:
    text = REPEATED_MARK.sub(r"\1", text)
    text = SPACE_BEFORE_PUNCTUATION.sub(r"\1", text)
    return DOUBLE_SPACE.sub(" ", text)
