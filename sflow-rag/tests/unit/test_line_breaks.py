"""Bóc tách giữ khoảng cách ở chỗ người soạn xuống dòng hay gõ tab: ô bảng Word nhiều đoạn, đoạn văn có ngắt dòng hoặc
tab, ô bảng tính xuống dòng bằng Alt+Enter, dòng tệp chữ có tab. Chữ hai bên không được dính liền thành một từ — dính
thì câu trích dẫn khó đọc và tìm theo từ khoá không ra."""

import io

import docx
from openpyxl import Workbook

from sflow_rag.ingestion.extract import extract_document
from sflow_rag.ingestion.model import FileType
from sflow_rag.ingestion.text_tools import clean_line


def _texts(content: bytes, file_type: FileType) -> list[str]:
    return [block.text for block in extract_document(content, file_type).blocks]


def _docx_table_with_two_line_cell() -> bytes:
    """Bảng Word hai dòng; ô "Thời gian" của dòng dữ liệu có hai đoạn: "07 tuần" rồi "29/6-16/08/2026"."""
    document = docx.Document()
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Nội dung"
    table.cell(0, 1).text = "Thời gian"
    table.cell(1, 0).text = "Thực tập tốt nghiệp"
    time_cell = table.cell(1, 1)
    time_cell.text = "07 tuần"
    time_cell.add_paragraph("29/6-16/08/2026")
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def _docx_paragraph_with_tab_and_break() -> bytes:
    """Một đoạn văn: "Nơi nhận:", dấu tab, "Các Khoa", ngắt dòng (Shift+Enter), "Lưu văn thư"."""
    document = docx.Document()
    run = document.add_paragraph().add_run("Nơi nhận:")
    run.add_tab()
    run.add_text("Các Khoa")
    run.add_break()
    run.add_text("Lưu văn thư")
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def _xlsx_with_two_line_cell() -> bytes:
    """Bảng tính hai cột; ô "Đơn vị phụ trách" xuống dòng giữa hai đơn vị."""
    workbook = Workbook()
    sheet = workbook.active
    assert sheet is not None
    sheet.append(["Nội dung", "Đơn vị phụ trách"])
    sheet.append(["Chấm điểm thực tập", "Khoa VT1\nTrung tâm KT&ĐBCLGD"])
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def test_o_bang_word_nhieu_doan_khong_dinh_chu() -> None:
    """Ô bảng có hai đoạn: chữ hai đoạn cách nhau một dấu cách, không thành "07 tuần29/6-16/08/2026"."""
    texts = _texts(_docx_table_with_two_line_cell(), FileType.DOCX)
    assert any("07 tuần 29/6-16/08/2026" in text for text in texts), texts


def test_doan_van_word_co_tab_va_ngat_dong_khong_dinh_chu() -> None:
    """Tab và ngắt dòng trong một đoạn văn thành dấu cách."""
    assert _texts(_docx_paragraph_with_tab_and_break(), FileType.DOCX) == ["Nơi nhận: Các Khoa Lưu văn thư"]


def test_o_bang_tinh_xuong_dong_khong_dinh_chu() -> None:
    """Ô bảng tính xuống dòng bằng Alt+Enter: hai đơn vị cách nhau một dấu cách."""
    texts = _texts(_xlsx_with_two_line_cell(), FileType.XLSX)
    assert any("Khoa VT1 Trung tâm KT&ĐBCLGD" in text for text in texts), texts


def test_dong_tep_chu_co_tab_khong_dinh_chu() -> None:
    """Tệp chữ chép từ bảng (cột cách nhau bằng tab): các cột cách nhau một dấu cách."""
    assert _texts("Phụ cấp ăn trưa\t30.000 đồng".encode(), FileType.TXT) == ["Phụ cấp ăn trưa 30.000 đồng"]


def test_ky_tu_dieu_khien_khac_van_bi_bo() -> None:
    """Ký tự điều khiển không phải khoảng trắng, dấu cách độ rộng 0 và ký tự riêng của phông vẫn bị bỏ hẳn."""
    assert clean_line("Nghỉ\x07 phép​ năm") == "Nghỉ phép năm"
