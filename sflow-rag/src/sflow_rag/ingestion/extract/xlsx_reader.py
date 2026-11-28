"""Bóc chữ bảng tính bằng openpyxl: mỗi trang tính mở một mục mang tên trang tính, dòng có chữ đầu tiên là tiêu đề
cột, mỗi dòng sau thành "Cột: giá trị; …" kèm số dòng như Excel hiện. Ô công thức lấy giá trị đã tính lưu trong tệp.
"""

from collections.abc import Iterator
from datetime import date, datetime, time
from io import BytesIO

from openpyxl import load_workbook
from openpyxl.worksheet._read_only import ReadOnlyWorksheet
from openpyxl.worksheet.worksheet import Worksheet

from sflow_rag.ingestion.extract.rows import row_text
from sflow_rag.ingestion.limits import MAX_XLSX_DATA_ROWS
from sflow_rag.ingestion.model import Block, BlockKind, ExtractedDocument, ExtractionError, FailureReason
from sflow_rag.ingestion.text_tools import clean_line

SHEET_RANK = 1
"""Cấp của mục trang tính — cấp cao nhất, mỗi trang tính một mục riêng."""

DATE_FORMAT = "%d/%m/%Y"
"""Ngày viết theo kiểu Việt Nam, như người dùng gõ khi hỏi."""

Sheet = Worksheet | ReadOnlyWorksheet
"""Trang tính mở thường hoặc mở chế độ chỉ đọc — hai lớp khác nhau, cùng cách đọc dòng."""


def count_xlsx_data_rows(content: bytes) -> int:
    """Số dòng dữ liệu trên mọi trang tính, không tính dòng tiêu đề cột — kiểm lúc tải lên."""
    workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
    try:
        return sum(max(len(list(_text_rows(sheet))) - 1, 0) for sheet in workbook.worksheets)
    finally:
        workbook.close()


def read_xlsx(content: bytes) -> ExtractedDocument:
    """Bóc mọi trang tính thành khối; quá trần số dòng dữ liệu thì báo tệp quá lớn."""
    workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
    try:
        blocks: list[Block] = []
        data_rows = 0
        for sheet in workbook.worksheets:
            sheet_blocks = _sheet_blocks(sheet)
            data_rows += sum(1 for block in sheet_blocks if block.kind is BlockKind.ROW)
            blocks.extend(sheet_blocks)
    finally:
        workbook.close()
    if data_rows > MAX_XLSX_DATA_ROWS:
        raise ExtractionError(FailureReason.TOO_LARGE, f"bảng tính có {data_rows} dòng dữ liệu")
    return ExtractedDocument(blocks=blocks)


def _sheet_blocks(sheet: Sheet) -> list[Block]:
    rows = list(_text_rows(sheet))
    if not rows:
        return []
    blocks = [Block(BlockKind.HEADING, sheet.title, heading_rank=SHEET_RANK)]
    (_, header), *data_rows = rows
    for row_number, cells in data_rows:
        blocks.append(Block(BlockKind.ROW, row_text(header, cells), row_number=row_number))
    return blocks


def _text_rows(sheet: Sheet) -> Iterator[tuple[int, list[str]]]:
    """Các dòng có ít nhất một ô có chữ, kèm số dòng đếm từ 1."""
    # Bản khai kiểu của openpyxl gán iter_rows của trang tính chỉ đọc bằng hàm của Worksheet nên mypy báo nhầm;
    # chạy thật thì hai lớp đều có iter_rows cùng tham số
    rows = sheet.iter_rows(values_only=True)  # type: ignore[misc]
    for row_number, values in enumerate(rows, start=1):
        cells = [_cell_text(value) for value in values]
        if any(cells):
            yield row_number, cells


def _cell_text(value: object) -> str:
    """Chữ của một ô: số nguyên không kèm ".0", ngày theo kiểu Việt Nam, ô trống thành chuỗi rỗng."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, datetime) and value.time() == time():
        return value.strftime(DATE_FORMAT)
    if isinstance(value, date) and not isinstance(value, datetime):
        return value.strftime(DATE_FORMAT)
    return clean_line(str(value))
