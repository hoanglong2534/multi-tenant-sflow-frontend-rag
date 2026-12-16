"""Nhận ra câu chỉ là lời chào hoặc cảm ơn — hàm thuần. Câu như vậy được trả lời bằng câu cố định, không gọi mô hình,
không tính lượt hỏi."""

import re

from sflow_rag.common.text import strip_accents

GREETING_MAX_WORDS = 8
"""Số từ tối đa của một câu chào."""

GREETING_WORDS = frozenset(
    {
        "xin", "chao", "hello", "hi", "alo", "ban", "tro", "ly", "ao", "oi", "a", "nhe", "cam", "on", "nhieu",
        "thank", "thanks", "you", "ok", "vang", "da", "rat", "tot", "minh", "em", "anh", "chi", "chuc", "buoi",
        "sang", "chieu", "toi", "good", "morning", "afternoon", "evening", "hey", "oke", "okay", "okie",
        "tks", "thks", "lot", "much", "very",
    }
)  # fmt: skip
"""Từ được phép có trong một câu chào (đã bỏ dấu, viết thường)."""

GREETING_TRIGGERS = (
    "chao", "hello", "hi", "hey", "alo", "cam on", "thank", "thanks", "tks", "thks", "good morning",
    "ok", "oke", "okay", "okie",
)  # fmt: skip
"""Phải có ít nhất một cụm này mới là câu chào, cảm ơn hoặc lời đáp "ok" kết thúc lượt hỏi."""

WORD = re.compile(r"[a-z0-9]+")
"""Một từ sau khi bỏ dấu."""


def is_greeting(question: str) -> bool:
    """Cả câu chỉ là lời chào hoặc cảm ơn, ví dụ "Chào bạn", "Cảm ơn trợ lý nhé"."""
    words = WORD.findall(strip_accents(question))
    if not words or len(words) > GREETING_MAX_WORDS:
        return False
    if not all(word in GREETING_WORDS for word in words):
        return False
    joined = f" {' '.join(words)} "
    return any(f" {trigger} " in joined for trigger in GREETING_TRIGGERS)
