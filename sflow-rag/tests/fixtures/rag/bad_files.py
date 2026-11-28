"""Tệp sai để thử nhánh từ chối khi tải tài liệu tri thức lên — sinh ngay lúc chạy kiểm thử, không lưu sẵn.

Giới hạn đọc từ chính mã của rag-service: chỉ PDF, DOCX, TXT, XLSX; tối đa 20 MB mỗi tệp; PDF tối đa 300 trang;
XLSX tối đa 10.000 dòng dữ liệu; loại tệp xác định theo nội dung thật, không theo đuôi; tệp rỗng bị từ chối.
"""

from dataclasses import dataclass
from io import BytesIO
from zipfile import ZipFile

from openpyxl import Workbook
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

from sflow_rag.ingestion.limits import MAX_FILE_BYTES, MAX_PDF_PAGES, MAX_XLSX_DATA_ROWS

INVALID_FILE = "MSG-84"
"""Mã câu báo tệp sai loại, lệch đuôi, rỗng hoặc quá dung lượng."""

TOO_LONG = "MSG-120"
"""Mã câu báo PDF quá số trang, bảng tính quá số dòng."""


@dataclass(frozen=True)
class BadFile:
    """Một tệp sai và lý do nó phải bị từ chối."""

    file_name: str
    content: bytes
    problem: str
    expected_code: str
    """Mã câu báo máy chủ phải trả khi nhận tệp này."""


def _pdf_with_pages(page_count: int) -> bytes:
    buffer = BytesIO()
    canvas = Canvas(buffer, pagesize=A4, invariant=1)
    for page_number in range(1, page_count + 1):
        canvas.drawString(72, 760, f"Page {page_number}")
        canvas.showPage()
    canvas.save()
    return buffer.getvalue()


def pdf_named_as_docx() -> BadFile:
    """Nội dung PDF thật nhưng mang đuôi `.docx` — lệch giữa đuôi và nội dung."""
    return BadFile("Quy chế giả.docx", _pdf_with_pages(1), "đuôi .docx nhưng nội dung là PDF", INVALID_FILE)


def text_named_as_pdf() -> BadFile:
    """Chữ thuần mang đuôi `.pdf`."""
    return BadFile(
        "Thông báo.pdf", "Đây là chữ thuần, không phải PDF.\n".encode(), "đuôi .pdf nhưng nội dung là chữ", INVALID_FILE
    )


def empty_file() -> BadFile:
    """Tệp 0 byte."""
    return BadFile("Tài liệu rỗng.txt", b"", "tệp rỗng", INVALID_FILE)


def oversized_text() -> BadFile:
    """Tệp chữ hợp lệ nhưng lớn hơn trần 1 byte."""
    line = "Dòng chữ lặp lại để tệp vượt cỡ cho phép.\n".encode()
    body = line * (MAX_FILE_BYTES // len(line))
    # Đệm bằng ký tự một byte cho đủ cỡ: cắt ngang chuỗi có dấu sẽ đứt đôi một chữ, tệp thành không đọc được
    # và bị từ chối vì lý do khác với lý do cần thử
    padding = b"." * (MAX_FILE_BYTES + 1 - len(body))
    return BadFile("Tệp quá lớn.txt", body + padding, "vượt 20 MB", INVALID_FILE)


def pdf_over_page_limit() -> BadFile:
    """PDF hợp lệ nhưng nhiều hơn trần một trang."""
    return BadFile("Tài liệu 301 trang.pdf", _pdf_with_pages(MAX_PDF_PAGES + 1), "PDF vượt 300 trang", TOO_LONG)


def xlsx_over_row_limit() -> BadFile:
    """Bảng tính hợp lệ nhưng nhiều hơn trần một dòng dữ liệu."""
    workbook = Workbook(write_only=True)
    sheet = workbook.create_sheet("Dữ liệu")
    sheet.append(["STT", "Nội dung"])
    for row_number in range(1, MAX_XLSX_DATA_ROWS + 2):
        sheet.append([row_number, f"Dòng {row_number}"])
    buffer = BytesIO()
    workbook.save(buffer)
    return BadFile("Bảng quá dài.xlsx", buffer.getvalue(), "XLSX vượt 10.000 dòng dữ liệu", TOO_LONG)


def binary_named_as_text() -> BadFile:
    """Dữ liệu nhị phân (có byte 0) mang đuôi `.txt` — không giải mã được thành chữ."""
    return BadFile("Ghi chú.txt", bytes(range(256)) * 16, "đuôi .txt nhưng là dữ liệu nhị phân", INVALID_FILE)


def zip_named_as_docx() -> BadFile:
    """Tệp ZIP thường (không có phần khai báo của tài liệu Office) mang đuôi `.docx`."""
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        archive.writestr("ghi-chu.txt", "Tệp nén thường, không phải tài liệu Word.")
    return BadFile("Hồ sơ.docx", buffer.getvalue(), "đuôi .docx nhưng là tệp ZIP thường", INVALID_FILE)


def all_bad_files() -> list[BadFile]:
    """Mọi tệp sai — để chạy một ca cho mỗi tệp."""
    return [
        pdf_named_as_docx(),
        text_named_as_pdf(),
        empty_file(),
        oversized_text(),
        pdf_over_page_limit(),
        xlsx_over_row_limit(),
        binary_named_as_text(),
        zip_named_as_docx(),
    ]
