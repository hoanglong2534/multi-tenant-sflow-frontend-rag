"""Bóc chữ PDF theo từng trang bằng pypdf: ghép các dòng bị ngắt thành đoạn văn, nhận dòng tiêu đề, bỏ số trang ở
chân trang. Trang chỉ có ảnh (sơ đồ, bìa) được bỏ qua; quá nửa số trang chỉ có ảnh thì cả tệp coi là bản quét.
"""

import logging
import re
from io import BytesIO

from pypdf import PageObject, PdfReader

from sflow_rag.ingestion.headings import heading_rank
from sflow_rag.ingestion.limits import MAX_PDF_PAGES, SCANNED_PAGE_SHARE, SCANNED_TEXT_LIMIT
from sflow_rag.ingestion.model import Block, BlockKind, ExtractedDocument, ExtractionError, FailureReason
from sflow_rag.ingestion.text_tools import clean_line

logger = logging.getLogger(__name__)

PAGE_NUMBER_LINE = re.compile(r"^(Trang|Page)?\s*\d+(\s*(/|of|trên)\s*\d+)?$", re.IGNORECASE)
"""Dòng chỉ ghi số trang ("Trang 3", "3 / 10", "Page 2 of 5") — chân trang, không phải nội dung."""

PARAGRAPH_ENDINGS = (".", "!", "?", ":", ";", "…", '"', "”", ")")
"""Dòng kết thúc bằng các dấu này là hết một đoạn văn; dòng khác là đoạn văn bị ngắt, nối với dòng sau."""

FULL_LINE_RATIO = 0.8
"""Dòng dài từ 80 % dòng dài nhất của trang trở lên là dòng chạy hết khổ giấy — dòng kế tiếp là phần nối của câu."""


def open_pdf(content: bytes) -> PdfReader:
    """Mở PDF; có mật khẩu mở thì thử mật khẩu rỗng như trình xem PDF vẫn làm, không được thì báo không đọc được."""
    reader = PdfReader(BytesIO(content))
    if reader.is_encrypted and not reader.decrypt(""):
        raise ExtractionError(FailureReason.UNREADABLE, "PDF có mật khẩu")
    return reader


def count_pdf_pages(content: bytes) -> int:
    """Số trang của PDF — kiểm lúc tải lên, chưa bóc chữ."""
    return len(open_pdf(content).pages)


def read_pdf(content: bytes) -> ExtractedDocument:
    """Bóc mọi trang thành các khối theo thứ tự; tiêu đề kế thừa qua trang do bộ chia đoạn lo."""
    reader = open_pdf(content)
    page_count = len(reader.pages)
    if page_count > MAX_PDF_PAGES:
        raise ExtractionError(FailureReason.TOO_LARGE, f"PDF có {page_count} trang")
    blocks: list[Block] = []
    image_pages: list[int] = []
    for page_number, page in enumerate(reader.pages, start=1):
        raw_text = page.extract_text() or ""
        if _is_image_page(page, raw_text):
            image_pages.append(page_number)
            continue
        blocks.extend(_read_page(raw_text, page_number))
    if image_pages and len(image_pages) > SCANNED_PAGE_SHARE * page_count:
        raise ExtractionError(FailureReason.SCANNED, f"{len(image_pages)}/{page_count} trang chỉ có ảnh")
    if image_pages:
        logger.info("Bỏ qua %d trang chỉ có ảnh của PDF: %s", len(image_pages), image_pages)
    return ExtractedDocument(blocks=blocks, page_count=page_count)


def _is_image_page(page: PageObject, raw_text: str) -> bool:
    """Trang có ảnh mà gần như không có chữ — trang quét, trang sơ đồ hay trang bìa."""
    return len(page.images) > 0 and len(raw_text.strip()) < SCANNED_TEXT_LIMIT


def _read_page(raw_text: str, page_number: int) -> list[Block]:
    lines = _drop_page_numbers([line for line in map(clean_line, raw_text.splitlines()) if line])
    if not lines:
        return []
    full_line_length = FULL_LINE_RATIO * max(len(line) for line in lines)
    return _PageAssembler(page_number, full_line_length).assemble(lines)


def _drop_page_numbers(lines: list[str]) -> list[str]:
    """Bỏ dòng số trang ở đầu và cuối trang. Dòng chỉ có số ở giữa trang (ô bảng) giữ nguyên."""
    start = 0
    end = len(lines)
    while start < end and PAGE_NUMBER_LINE.match(lines[start]):
        start += 1
    while end > start and PAGE_NUMBER_LINE.match(lines[end - 1]):
        end -= 1
    return lines[start:end]


class _PageAssembler:
    """Ghép các dòng của một trang thành khối tiêu đề và khối đoạn văn."""

    def __init__(self, page_number: int, full_line_length: float) -> None:
        self.page_number = page_number
        self.full_line_length = full_line_length
        self.blocks: list[Block] = []
        self.paragraph: list[str] = []

    def assemble(self, lines: list[str]) -> list[Block]:
        previous: str | None = None
        for line in lines:
            rank = heading_rank(line)
            if rank is not None and not self._continues_sentence(previous):
                self._flush()
                self.blocks.append(Block(BlockKind.HEADING, line, page=self.page_number, heading_rank=rank))
            else:
                self.paragraph.append(line)
                if line.endswith(PARAGRAPH_ENDINGS):
                    self._flush()
            previous = line
        self._flush()
        return self.blocks

    def _continues_sentence(self, previous: str | None) -> bool:
        """Dòng trước chạy hết khổ mà chưa hết câu thì dòng này là phần nối, dù trông giống tiêu đề."""
        if previous is None or previous.endswith(PARAGRAPH_ENDINGS):
            return False
        return len(previous) >= self.full_line_length

    def _flush(self) -> None:
        if self.paragraph:
            self.blocks.append(Block(BlockKind.TEXT, " ".join(self.paragraph), page=self.page_number))
            self.paragraph = []
