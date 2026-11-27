"""Kiểm mẫu `LIKE` tìm từ khoá của danh sách phiên hỏi đáp và kho tri thức: thoát ký tự đặc biệt, cách xử lý dấu riêng
của từng nơi (hỏi đáp bỏ dấu ở Python, kho tri thức để CSDL bỏ dấu cả hai vế)."""

import pytest

from sflow_rag.chat.repository import like_pattern as session_pattern
from sflow_rag.knowledge.repository import like_pattern as document_pattern


@pytest.mark.parametrize(
    ("keyword", "expected"),
    [
        ("Nghỉ Phép", "%nghi phep%"),
        ("  Đơn  ", "%don%"),
        ("50%", "%50\\%%"),
        ("a_b", "%a\\_b%"),
        ("c:\\temp", "%c:\\\\temp%"),
    ],
)
def test_session_pattern_strips_accents_and_escapes(keyword: str, expected: str) -> None:
    """Tìm phiên: viết thường, bỏ dấu ngay ở Python, thoát `%`, `_`, `\\`."""
    assert session_pattern(keyword) == expected


@pytest.mark.parametrize(
    ("keyword", "expected"),
    [
        ("Nghỉ Phép", "%Nghỉ Phép%"),
        ("  Đơn  ", "%Đơn%"),
        ("50%", "%50\\%%"),
        ("a_b", "%a\\_b%"),
        ("c:\\temp", "%c:\\\\temp%"),
        ("", None),
        ("   ", None),
        (None, None),
    ],
)
def test_document_pattern_keeps_accents_for_sql(keyword: str | None, expected: str | None) -> None:
    """Tìm tài liệu: giữ nguyên chữ để CSDL bỏ dấu cả hai vế; từ khoá rỗng là không lọc."""
    assert document_pattern(keyword) == expected
