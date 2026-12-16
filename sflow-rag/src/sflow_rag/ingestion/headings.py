"""Nhận dạng dòng tiêu đề của văn bản nghiệp vụ tiếng Việt (Phần, Chương, Mục, Điều, Bước, Bài, 1.2.) và cấp của nó."""

import re

MAX_HEADING_CHARS = 120
"""Dòng dài hơn chừng này không phải tiêu đề."""

SENTENCE_ENDINGS = (".", ",", ";", ":", "!", "?")
"""Tiêu đề không kết thúc bằng dấu câu — dòng kết thúc như vậy là câu văn bắt đầu bằng chữ "Điều", "Mục"…"""

LABEL_COLON = ":"
"""Dấu kết thúc của nhãn mục kiểu công văn ("1. Đối tượng:", "2. Khung thời gian:")."""

MAX_LABEL_WORDS = 6
"""Dòng số kết thúc bằng dấu hai chấm chỉ là tiêu đề khi ngắn chừng này từ; dài hơn là câu dẫn ("1. Người lao động
nộp đơn kèm các giấy tờ sau:")."""

NUMBERED_RANK_BASE = 4
"""Tiêu đề chỉ có số (1., 3.1.) xếp dưới "Điều": cấp = 4 + số tầng của số."""

ROMAN_OR_NUMBER = r"(?:[IVXLC]+|\d+)"
"""Số thứ tự viết bằng chữ số La Mã hoặc chữ số thường (Chương II, Chương 2)."""


def _keyword(*words: str) -> str:
    """Từ khoá viết hoa chữ đầu hoặc viết hoa cả từ. Không bỏ qua hoa thường hẳn: dòng PDF bị ngắt giữa câu có thể
    bắt đầu bằng "điều 5 quy định…" viết thường."""
    variants = [variant for word in words for variant in (word, word.upper())]
    return "(?:" + "|".join(variants) + ")"


KEYWORD_HEADINGS: tuple[tuple[re.Pattern[str], int], ...] = (
    (re.compile(rf"^{_keyword('Phần')}\s+{ROMAN_OR_NUMBER}\b"), 1),
    (re.compile(rf"^{_keyword('Phụ lục')}(\s+{ROMAN_OR_NUMBER})?\b"), 1),
    (re.compile(rf"^{_keyword('Chương')}\s+{ROMAN_OR_NUMBER}\b"), 2),
    (re.compile(rf"^{_keyword('Mục')}\s+\d+(\.\d+)*\b"), 3),
    (re.compile(rf"^{_keyword('Điều', 'Bước', 'Bài')}\s+\d+\b"), 4),
)
"""Mẫu tiêu đề có từ khoá và cấp của nó; cấp số nhỏ là cấp cao."""

NUMBERED_HEADING = re.compile(r"^(\d{1,2}(?:\.\d{1,2})*)\.?\s+(\S)")
"""Tiêu đề chỉ có số như "3.1. Đề xuất". Mỗi tầng số tối đa 2 chữ số để không nhận nhầm "1.240 tấn"."""


def heading_rank(line: str) -> int | None:
    """Cấp của dòng nếu là tiêu đề, `None` nếu là câu văn thường."""
    text = _without_label_colon(line.strip())
    if not text or len(text) > MAX_HEADING_CHARS or text.endswith(SENTENCE_ENDINGS):
        return None
    for pattern, rank in KEYWORD_HEADINGS:
        if pattern.match(text):
            return rank
    numbered = NUMBERED_HEADING.match(text)
    if numbered is None or not numbered.group(2).isupper():
        return None
    depth = numbered.group(1).count(".") + 1
    return NUMBERED_RANK_BASE + depth


def _without_label_colon(text: str) -> str:
    """Bỏ dấu hai chấm cuối của nhãn mục có số và ngắn, để nhãn đó được xét như tiêu đề. Văn bản hành chính hay viết
    mục là "2. Khung thời gian:" — không nhận thì cả mục dính vào phần mở đầu thành một đoạn dài, khó tìm đúng.
    Dòng có từ khoá ("Điều 5 quy định như sau:") giữ nguyên dấu nên vẫn là câu văn."""
    is_short_label = len(text.split()) <= MAX_LABEL_WORDS and NUMBERED_HEADING.match(text) is not None
    if text.endswith(LABEL_COLON) and is_short_label:
        return text.removesuffix(LABEL_COLON).rstrip()
    return text
