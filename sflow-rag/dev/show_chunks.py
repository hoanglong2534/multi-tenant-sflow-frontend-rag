"""In các đoạn mà rag-service chia ra từ một tệp tri thức — để xem tận mắt kết quả kiểm tệp, bóc chữ, chia đoạn và
gắn cờ mà không cần cơ sở dữ liệu hay mô hình.

    uv run python -m dev.show_chunks "tests/fixtures/rag/build/minhlong/Quy chế nghỉ phép 2026.pdf"
"""

import argparse
import logging
from pathlib import Path

from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language, render_message
from sflow_rag.ingestion.chunker import chunk_document
from sflow_rag.ingestion.extract import extract_document
from sflow_rag.ingestion.file_check import check_knowledge_file
from sflow_rag.ingestion.model import ExtractionError

logger = logging.getLogger("show_chunks")

PREVIEW_CHARS = 200
"""Số ký tự đầu của mỗi đoạn được in; `--full` in cả đoạn."""


def main() -> None:
    """Đọc tham số dòng lệnh, chia đoạn tệp và in từng đoạn."""
    parser = argparse.ArgumentParser(description="In các đoạn chia ra từ một tệp tri thức")
    parser.add_argument("path", type=Path, help="tệp PDF, DOCX, TXT hoặc XLSX")
    parser.add_argument("--full", action="store_true", help="in cả nội dung đoạn thay vì 200 ký tự đầu")
    arguments = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    content = arguments.path.read_bytes()
    try:
        checked = check_knowledge_file(arguments.path.name, content)
        chunks = chunk_document(extract_document(content, checked.file_type))
    except AppError as error:
        logger.info("Bị từ chối lúc tải lên: %s", render_message(error.code, Language.VI, error.params))
        return
    except ExtractionError as error:
        logger.info("Thất bại khi bóc chữ: %s (%s)", error.reason, error.detail)
        return

    flagged = sum(chunk.flagged for chunk in chunks)
    logger.info("%s · %s · %d đoạn · %d đoạn bị gắn cờ\n", arguments.path.name, checked.file_type, len(chunks), flagged)
    for chunk in chunks:
        pages = "" if chunk.page_from is None else f" · trang {chunk.page_from}–{chunk.page_to}"
        flag = " · GẮN CỜ" if chunk.flagged else ""
        text = chunk.content if arguments.full else chunk.content[:PREVIEW_CHARS]
        logger.info("#%d [%s]%s%s\n%s\n", chunk.seq, chunk.section_path or "—", pages, flag, text)


if __name__ == "__main__":
    main()
