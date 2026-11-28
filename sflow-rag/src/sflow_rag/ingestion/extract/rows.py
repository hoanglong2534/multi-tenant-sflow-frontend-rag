"""Viết một dòng bảng thành chữ "Cột: giá trị; …" — lặp tiêu đề cột ở mỗi dòng để đoạn nào cũng tự đủ nghĩa."""

from collections.abc import Sequence


def row_text(header: Sequence[str], cells: Sequence[str]) -> str:
    """Ghép từng ô với tên cột của nó, bỏ ô trống. Cột không có tên lấy tên "Cột n" (đếm từ 1)."""
    parts: list[str] = []
    for index, value in enumerate(cells):
        if not value:
            continue
        name = header[index] if index < len(header) and header[index] else f"Cột {index + 1}"
        parts.append(f"{name}: {value}")
    return "; ".join(parts)
