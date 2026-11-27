"""Xử lý chữ dùng ở nhiều tầng: bỏ dấu tiếng Việt để so khớp, dựng mẫu `LIKE` tìm từ khoá."""

import unicodedata


def strip_accents(text: str) -> str:
    """Chữ viết thường, bỏ dấu tiếng Việt (cả "đ") — để so mẫu không phụ thuộc người gõ có dấu hay không."""
    decomposed = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(char for char in decomposed if unicodedata.category(char) != "Mn")


def contains_pattern(keyword: str) -> str:
    """Mẫu `LIKE` tìm `keyword` ở bất kỳ đâu: thoát ký tự đặc biệt của `LIKE` rồi bọc `%…%`.

    Hoa thường và dấu do câu SQL xử lý (`lower(unaccent(…))`).
    """
    escaped = keyword.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"
