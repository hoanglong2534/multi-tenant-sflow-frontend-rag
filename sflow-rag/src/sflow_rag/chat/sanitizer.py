"""Lọc định dạng câu trả lời của mô hình trước khi lưu — hàm thuần.

Giao diện chỉ hiện định dạng cơ bản (chữ đậm, danh sách, bảng, dấu trích dẫn do máy chủ dựng). Bỏ ảnh, thẻ HTML và mọi
liên kết ra ngoài — kể cả khi tài liệu độc dụ mô hình chèn chúng vào câu trả lời.
"""

import re

IMAGE = re.compile(r"!\[[^\]]*\]\([^)]*\)")
"""Ảnh dạng Markdown `![chữ](địa chỉ)`."""

LINK = re.compile(r"\[([^\]]+)\]\([^)]*\)")
"""Liên kết dạng Markdown `[chữ](địa chỉ)` — giữ lại phần chữ."""

HTML_COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)
"""Chú thích HTML."""

HTML_TAG = re.compile(r"</?[A-Za-z][^<>]*>")
"""Thẻ HTML mở hoặc đóng, kể cả liên kết tự động `<https://…>`."""

BARE_URL = re.compile(r"(?:https?://|ftp://|www\.)[^\s)\]>]+", re.IGNORECASE)
"""Địa chỉ trang viết trần."""

EMPTY_LINES = re.compile(r"\n{3,}")
"""Nhiều dòng trống liền nhau còn lại sau khi bỏ."""


def sanitize_answer(text: str) -> str:
    """Câu trả lời không còn ảnh, HTML, liên kết ra ngoài."""
    text = IMAGE.sub("", text)
    text = LINK.sub(r"\1", text)
    text = HTML_COMMENT.sub("", text)
    text = HTML_TAG.sub("", text)
    text = BARE_URL.sub("", text)
    return EMPTY_LINES.sub("\n\n", text).strip()
