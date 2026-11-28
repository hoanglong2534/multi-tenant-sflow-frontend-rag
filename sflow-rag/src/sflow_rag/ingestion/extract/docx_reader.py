"""Bóc chữ DOCX bằng python-docx theo đúng thứ tự đoạn văn và bảng; tiêu đề nhận theo kiểu Heading hoặc theo mẫu
"Chương / Điều…", mỗi dòng bảng viết thành "Cột: giá trị; …". Đầu trang, chân trang và hộp chữ không đọc.
"""

from io import BytesIO

import docx
from docx.table import Table
from docx.text.paragraph import Paragraph

from sflow_rag.ingestion.extract.rows import row_text
from sflow_rag.ingestion.headings import heading_rank
from sflow_rag.ingestion.model import Block, BlockKind, ExtractedDocument
from sflow_rag.ingestion.text_tools import clean_line

TITLE_STYLE = "Title"
"""Kiểu của dòng tên tài liệu — bỏ qua vì tên tài liệu đã đứng đầu mỗi đoạn khi nhúng."""

HEADING_STYLE_PREFIX = "Heading "
"""Tiền tố tên kiểu tiêu đề của Word ("Heading 1", "Heading 2"…)."""

STYLE_RANK_STEP = 2
"""Tiêu đề không có số theo kiểu Heading n lấy cấp 2n — Heading 1 ngang "Chương", Heading 2 ngang "Điều"."""


def read_docx(content: bytes) -> ExtractedDocument:
    """Bóc thân văn bản thành các khối theo thứ tự."""
    document = docx.Document(BytesIO(content))
    blocks: list[Block] = []
    for item in document.iter_inner_content():
        if isinstance(item, Paragraph):
            block = _paragraph_block(item)
            if block is not None:
                blocks.append(block)
        else:
            blocks.extend(_table_blocks(item))
    return ExtractedDocument(blocks=blocks)


def _paragraph_block(paragraph: Paragraph) -> Block | None:
    text = clean_line(paragraph.text)
    style = paragraph.style.name if paragraph.style is not None else ""
    if not text or style == TITLE_STYLE:
        return None
    rank = heading_rank(text)
    if rank is None:
        rank = _style_rank(style)
    if rank is None:
        return Block(BlockKind.TEXT, text)
    return Block(BlockKind.HEADING, text, heading_rank=rank)


def _style_rank(style: str) -> int | None:
    """Cấp của tiêu đề theo kiểu Word; `None` khi không phải kiểu tiêu đề."""
    level = style.removeprefix(HEADING_STYLE_PREFIX)
    if style.startswith(HEADING_STYLE_PREFIX) and level.isdigit():
        return int(level) * STYLE_RANK_STEP
    return None


def _table_blocks(table: Table) -> list[Block]:
    """Dòng đầu là tiêu đề cột; mỗi dòng sau thành một khối dòng bảng."""
    rows = [[clean_line(cell.text) for cell in row.cells] for row in table.rows]
    rows = [row for row in rows if any(row)]
    if len(rows) < 2:
        return [Block(BlockKind.TEXT, " ".join(cell for cell in row if cell)) for row in rows]
    header, *data_rows = rows
    return [Block(BlockKind.ROW, row_text(header, row)) for row in data_rows]
