"""Bóc chữ tệp chữ thuần: dò mã hoá (UTF-8, UTF-16 có BOM, mã hoá cũ), tách đoạn theo dòng trống, mỗi dòng là một
khối — dòng khớp mẫu "Chương / Điều…" là tiêu đề.
"""

from sflow_rag.ingestion.headings import heading_rank
from sflow_rag.ingestion.model import Block, BlockKind, ExtractedDocument, ExtractionError, FailureReason
from sflow_rag.ingestion.text_tools import clean_line, decode_text


def read_txt(content: bytes) -> ExtractedDocument:
    """Bóc mọi dòng có chữ thành khối theo thứ tự."""
    text = decode_text(content)
    if text is None:
        raise ExtractionError(FailureReason.UNREADABLE, "không giải mã được thành chữ")
    blocks: list[Block] = []
    for raw_line in text.splitlines():
        line = clean_line(raw_line)
        if not line:
            continue
        rank = heading_rank(line)
        if rank is None:
            blocks.append(Block(BlockKind.TEXT, line))
        else:
            blocks.append(Block(BlockKind.HEADING, line, heading_rank=rank))
    return ExtractedDocument(blocks=blocks)
