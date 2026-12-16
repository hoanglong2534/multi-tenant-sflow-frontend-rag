"""Bóc chữ bảng tính bằng openpyxl: mỗi trang tính mở một mục mang tên trang tính, dòng có chữ đầu tiên là tiêu đề
cột, mỗi dòng sau thành "Cột: giá trị; …" kèm số dòng như Excel hiện. Ô công thức lấy giá trị đã tính lưu trong tệp.
Trang tính bị ẩn bỏ qua cả lúc đếm dòng khi tải lên lẫn lúc đọc: người mở tệp không thấy trang đó, nên trợ lý không được
trả lời hay trích dẫn từ nó.
"""

import posixpath
import re
from collections.abc import Iterator
from datetime import date, datetime, time
from io import BytesIO
from typing import IO
from xml.etree.ElementTree import Element, fromstring, iterparse
from zipfile import ZipFile

from openpyxl import load_workbook
from openpyxl.worksheet._read_only import ReadOnlyWorksheet
from openpyxl.worksheet.worksheet import Worksheet

from sflow_rag.ingestion.extract.rows import row_text
from sflow_rag.ingestion.limits import MAX_XLSX_DATA_ROWS, MAX_XLSX_RAW_ROWS
from sflow_rag.ingestion.model import Block, BlockKind, ExtractedDocument, ExtractionError, FailureReason
from sflow_rag.ingestion.text_tools import clean_line

SHEET_RANK = 1
"""Cấp của mục trang tính — cấp cao nhất, mỗi trang tính một mục riêng."""

DATE_FORMAT = "%d/%m/%Y"
"""Ngày viết theo kiểu Việt Nam, như người dùng gõ khi hỏi."""

Sheet = Worksheet | ReadOnlyWorksheet
"""Trang tính mở thường hoặc mở chế độ chỉ đọc — hai lớp khác nhau, cùng cách đọc dòng."""

SHEET_PART = re.compile(r"xl/worksheets/[^/]+\.xml")
"""Tệp XML của một trang tính trong gói bảng tính."""

SPREADSHEET_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
"""Không gian tên của các thẻ trang tính."""

ROW_TAG = SPREADSHEET_NS + "row"
SHEET_DATA_TAG = SPREADSHEET_NS + "sheetData"
VALUE_TAGS = (SPREADSHEET_NS + "v", SPREADSHEET_NS + "t")
"""Thẻ chứa giá trị ô: giá trị số, công thức đã tính, chỉ số chuỗi dùng chung, hoặc chữ viết thẳng trong ô."""

WORKBOOK_PART = "xl/workbook.xml"
"""Tệp XML khai danh sách trang tính (tên, trạng thái ẩn hay hiện) của gói bảng tính."""

WORKBOOK_RELS_PART = "xl/_rels/workbook.xml.rels"
"""Tệp XML nối mỗi trang tính khai trong `WORKBOOK_PART` với tệp XML chứa dữ liệu của trang đó."""

SHEET_TAG = SPREADSHEET_NS + "sheet"
SHEET_RELATION_ID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
"""Thuộc tính của thẻ trang tính trỏ tới dòng nối của nó."""

RELATIONSHIP_TAG = "{http://schemas.openxmlformats.org/package/2006/relationships}Relationship"

VISIBLE = "visible"
"""Trạng thái trang tính đang hiện; `hidden` (bỏ ẩn được trong Excel) và `veryHidden` (chỉ bỏ ẩn bằng macro) là ẩn."""


class SheetRowsExceededError(Exception):
    """Bảng tính có quá nhiều dòng kể cả dòng trống."""


def count_xlsx_data_rows(content: bytes) -> int:
    """Số dòng dữ liệu trên mọi trang tính, không tính dòng tiêu đề cột — kiểm lúc tải lên, chạy ngay trong yêu cầu.

    Quét thẳng XML thay vì mở bằng openpyxl: openpyxl dựng đối tượng cho từng ô kể cả ô trống, bảng kẻ khung sẵn hàng
    trăm nghìn dòng mất hàng chục giây. Dòng có ô mang giá trị là dòng dữ liệu; ô chuỗi dùng chung chỉ có chỉ số nên
    chuỗi rỗng cũng được đếm — con số có thể lớn hơn số dòng có chữ một chút, chỉ chặn sớm hơn, không bỏ lọt. Trang tính
    bị ẩn không đếm — khớp với phần được đọc.

    Raises:
        SheetRowsExceededError: tổng số dòng kể cả dòng trống vượt trần.
    """
    data_rows = 0
    raw_rows = 0
    with ZipFile(BytesIO(content)) as package:
        hidden = _hidden_sheet_parts(package)
        for name in package.namelist():
            if not SHEET_PART.fullmatch(name) or name in hidden:
                continue
            with package.open(name) as sheet_xml:
                sheet_raw, sheet_valued = _scan_sheet(sheet_xml, MAX_XLSX_RAW_ROWS - raw_rows)
            raw_rows += sheet_raw
            data_rows += max(sheet_valued - 1, 0)
    return data_rows


def _hidden_sheet_parts(package: ZipFile) -> set[str]:
    """Tên tệp XML trong gói của các trang tính bị ẩn. Gói thiếu phần khai trang tính thì coi như không trang nào ẩn —
    chỉ đếm dư, không bỏ lọt."""
    names = set(package.namelist())
    if WORKBOOK_PART not in names or WORKBOOK_RELS_PART not in names:
        return set()
    # Hai tệp khai báo chỉ vài KB nên đọc trọn; cùng bộ phân tích an toàn như phần quét trang tính bên dưới
    workbook = fromstring(package.read(WORKBOOK_PART))  # noqa: S314
    relations = fromstring(package.read(WORKBOOK_RELS_PART))  # noqa: S314
    targets = {relation.get("Id"): relation.get("Target", "") for relation in relations.iter(RELATIONSHIP_TAG)}
    hidden_ids = [sheet.get(SHEET_RELATION_ID) for sheet in workbook.iter(SHEET_TAG) if sheet.get("state") != VISIBLE]
    return {_part_name(targets[relation_id]) for relation_id in hidden_ids if relation_id in targets}


def _part_name(target: str) -> str:
    """Tên tệp trong gói từ đường dẫn của dòng nối: đường bắt đầu bằng "/" tính từ gốc gói, còn lại tính từ `xl/`."""
    if target.startswith("/"):
        return target.lstrip("/")
    return posixpath.normpath(posixpath.join("xl", target))


def _scan_sheet(sheet_xml: IO[bytes], row_budget: int) -> tuple[int, int]:
    """Đếm `(mọi dòng, dòng có ô mang giá trị)` của một trang tính; quá `row_budget` dòng thì dừng và báo vượt trần."""
    raw_rows = 0
    valued_rows = 0
    row_has_value = False
    sheet_data: Element | None = None
    # Cùng bộ phân tích openpyxl dùng cho chính tệp này; expat từ bản 2.4 tự chặn khai báo thực thể nở theo cấp số nhân
    # và ElementTree không tải thực thể bên ngoài
    for event, element in iterparse(sheet_xml, events=("start", "end")):  # noqa: S314
        if event == "start":
            if element.tag == SHEET_DATA_TAG:
                sheet_data = element
            continue
        if element.tag in VALUE_TAGS and element.text and element.text.strip():
            row_has_value = True
        elif element.tag == ROW_TAG:
            raw_rows += 1
            if raw_rows > row_budget:
                raise SheetRowsExceededError
            valued_rows += row_has_value
            row_has_value = False
            if sheet_data is not None:
                sheet_data.clear()  # bỏ các dòng đã đếm để bộ nhớ không lớn theo số dòng
    return raw_rows, valued_rows


def read_xlsx(content: bytes) -> ExtractedDocument:
    """Bóc mọi trang tính đang hiện thành khối; quá trần số dòng dữ liệu thì báo tệp quá lớn."""
    workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
    try:
        blocks: list[Block] = []
        data_rows = 0
        for sheet in workbook.worksheets:
            if sheet.sheet_state != VISIBLE:
                continue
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
