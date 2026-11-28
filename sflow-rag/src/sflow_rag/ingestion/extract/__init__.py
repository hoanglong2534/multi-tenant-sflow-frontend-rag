"""Bóc chữ từ tệp tri thức: chọn bộ đọc theo loại tệp, đổi mọi lỗi của thư viện đọc tệp thành lý do thất bại."""

import logging
from collections.abc import Callable

from sflow_rag.ingestion.extract.docx_reader import read_docx
from sflow_rag.ingestion.extract.pdf_reader import read_pdf
from sflow_rag.ingestion.extract.txt_reader import read_txt
from sflow_rag.ingestion.extract.xlsx_reader import read_xlsx
from sflow_rag.ingestion.model import BlockKind, ExtractedDocument, ExtractionError, FailureReason, FileType

logger = logging.getLogger(__name__)

READERS: dict[FileType, Callable[[bytes], ExtractedDocument]] = {
    FileType.PDF: read_pdf,
    FileType.DOCX: read_docx,
    FileType.TXT: read_txt,
    FileType.XLSX: read_xlsx,
}
"""Bộ đọc của từng loại tệp."""


def extract_document(content: bytes, file_type: FileType) -> ExtractedDocument:
    """Bóc chữ của tệp. Tệp không có chữ nào cũng là không đọc được.

    Raises:
        ExtractionError: bản quét, quá số trang / số dòng, tệp hỏng hoặc không có chữ — lỗi cố định, không thử lại.
    """
    try:
        document = READERS[file_type](content)
    except ExtractionError:
        raise
    except Exception as error:
        # Thư viện đọc tệp ném nhiều loại lỗi khác nhau với tệp hỏng (lỗi cấu trúc, lỗi giải nén, lỗi XML…)
        logger.info("Không đọc được tệp %s: %s", file_type, error)
        raise ExtractionError(FailureReason.UNREADABLE, f"tệp {file_type} hỏng") from error
    if not any(block.kind is not BlockKind.HEADING for block in document.blocks):
        raise ExtractionError(FailureReason.UNREADABLE, "tệp không có chữ")
    return document
