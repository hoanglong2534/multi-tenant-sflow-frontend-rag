"""Bóc bảng tính: trang tính bị ẩn không được đọc và không tính vào số dòng lúc tải lên — người mở tệp không thấy trang
đó, nên trợ lý không được trả lời hay trích dẫn từ nội dung của nó."""

import io

import pytest
from openpyxl import Workbook

from sflow_rag.ingestion.extract.xlsx_reader import count_xlsx_data_rows, read_xlsx

VISIBLE_ROW = "Phụ cấp ăn trưa"
"""Chữ của dòng nằm trên trang tính hiện."""

HIDDEN_ROW = "Bảng lương nháp"
"""Chữ của các dòng nằm trên trang tính có thể bị ẩn."""

DRAFT_SHEET = "Nháp"
"""Tên trang tính có thể bị ẩn."""


def _workbook(draft_state: str) -> bytes:
    """Bảng tính hai trang: "Quy định" luôn hiện, một dòng dữ liệu; "Nháp" mang trạng thái `draft_state`, hai dòng."""
    workbook = Workbook()
    shown = workbook.active
    assert shown is not None
    shown.title = "Quy định"
    shown.append(["Khoản", "Mức"])
    shown.append([VISIBLE_ROW, 30000])
    draft = workbook.create_sheet(DRAFT_SHEET)
    draft.append(["Khoản", "Mức"])
    draft.append([HIDDEN_ROW, 1])
    draft.append([HIDDEN_ROW, 2])
    draft.sheet_state = draft_state
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _texts(content: bytes) -> list[str]:
    return [block.text for block in read_xlsx(content).blocks]


@pytest.mark.parametrize("state", ["hidden", "veryHidden"])
def test_trang_tinh_an_khong_duoc_doc(state: str) -> None:
    """Trang ẩn (kể cả kiểu chỉ mở lại được bằng mã macro) không thành mục, không thành dòng nào của tài liệu."""
    texts = _texts(_workbook(state))
    assert any(VISIBLE_ROW in text for text in texts)
    assert DRAFT_SHEET not in texts
    assert not any(HIDDEN_ROW in text for text in texts)


@pytest.mark.parametrize("state", ["hidden", "veryHidden"])
def test_trang_tinh_an_khong_tinh_vao_so_dong_luc_tai_len(state: str) -> None:
    """Số dòng dữ liệu kiểm lúc tải lên chỉ đếm trang hiện — khớp với phần thật sự được đọc."""
    assert count_xlsx_data_rows(_workbook(state)) == 1


def test_trang_tinh_hien_van_duoc_doc_va_dem_du() -> None:
    """Cả hai trang đều hiện: đọc và đếm đủ ba dòng dữ liệu."""
    content = _workbook("visible")
    assert count_xlsx_data_rows(content) == 3
    assert DRAFT_SHEET in _texts(content)
    assert sum(HIDDEN_ROW in text for text in _texts(content)) == 2
