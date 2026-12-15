"""Kiểm tệp tri thức lúc tải lên, trước khi lưu: loại tệp theo nội dung thật (không tin đuôi), dung lượng, số trang
của PDF và số dòng của bảng tính. Tệp sai bị từ chối ngay bằng câu báo nói rõ sai ở đâu.
"""

import logging
import math
from dataclasses import dataclass
from io import BytesIO
from pathlib import PurePath
from zipfile import BadZipFile, ZipFile

from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Message, decimal_message
from sflow_rag.ingestion.extract.pdf_reader import count_pdf_pages
from sflow_rag.ingestion.extract.xlsx_reader import SheetRowsExceededError, count_xlsx_data_rows
from sflow_rag.ingestion.limits import (
    BYTES_PER_MB,
    MAX_FILE_BYTES,
    MAX_PDF_PAGES,
    MAX_XLSX_DATA_ROWS,
    MAX_XLSX_RAW_ROWS,
)
from sflow_rag.ingestion.model import FileType
from sflow_rag.ingestion.text_tools import decode_text

logger = logging.getLogger(__name__)

PDF_HEADER_WINDOW = 1024
"""Chữ ký `%PDF-` phải nằm trong 1.024 byte đầu tệp — cùng cách trình xem PDF vẫn chấp nhận."""

ZIP_SIGNATURE = b"PK\x03\x04"
"""Chữ ký đầu tệp ZIP — DOCX và XLSX đều là tệp ZIP."""

OFFICE_MANIFEST = "[Content_Types].xml"
"""Phần khai báo có trong mọi tài liệu Office; tệp ZIP thường không có."""

OFFICE_MAIN_PARTS = {"word/document.xml": FileType.DOCX, "xl/workbook.xml": FileType.XLSX}
"""Phần chính quyết định tài liệu Office là văn bản Word hay bảng tính."""

ACCEPTED_TYPES = ", ".join(file_type.value for file_type in FileType)
"""Danh sách loại tệp được nhận, điền vào câu báo tệp không hợp lệ."""

ZIP_LABEL = "ZIP"
"""Tên loại cho tệp ZIP không phải tài liệu Office."""

UNKNOWN_LABEL = Message("không rõ loại", "unknown type")
"""Tên loại cho dữ liệu nhị phân không nhận ra."""


@dataclass(frozen=True)
class CheckedFile:
    """Tệp đã qua kiểm, sẵn sàng lưu."""

    file_type: FileType
    size_bytes: int
    page_count: int | None
    """Số trang; chỉ PDF có."""


def check_knowledge_file(file_name: str, content: bytes, size_bytes: int | None = None) -> CheckedFile:
    """Kiểm một tệp tải lên.

    Args:
        size_bytes: cỡ thật của tệp khi `content` chỉ là phần đầu — máy chủ không đọc hết tệp quá lớn vào bộ nhớ.
            Bỏ trống thì cỡ là độ dài `content`.

    Raises:
        AppError: 400 tệp sai loại, đuôi lệch nội dung, rỗng hoặc quá 20 MB ("Tệp không hợp lệ…");
            400 PDF quá 300 trang hoặc bảng tính quá 10.000 dòng ("Tệp … vượt giới hạn…").
    """
    real_size = len(content) if size_bytes is None else size_bytes
    extension = PurePath(file_name).suffix.lower()
    detected = detect_file_type(content)
    if not isinstance(detected, FileType) or detected.extension != extension:
        raise _invalid_file(extension, detected, real_size)
    if not content or real_size > MAX_FILE_BYTES:
        raise _invalid_file(extension, detected, real_size)
    if detected is FileType.TXT and _is_blank_text(content):
        # Tệp chữ chỉ có khoảng trắng, xuống dòng cũng là tệp rỗng — báo ngay thay vì nhận rồi mới lỗi lúc đánh chỉ mục
        raise _invalid_file(extension, detected, real_size)
    page_count = _check_length(file_name, detected, content)
    return CheckedFile(file_type=detected, size_bytes=len(content), page_count=page_count)


def _is_blank_text(content: bytes) -> bool:
    text = decode_text(content)
    return text is not None and not text.strip()


def detect_file_type(content: bytes) -> FileType | str | Message:
    """Loại tệp theo nội dung: một trong bốn loại được nhận, hoặc tên loại khác ("ZIP", "không rõ loại") để báo lỗi."""
    if b"%PDF-" in content[:PDF_HEADER_WINDOW]:
        return FileType.PDF
    if content.startswith(ZIP_SIGNATURE):
        return _office_type(content)
    if decode_text(content) is not None:
        return FileType.TXT
    return UNKNOWN_LABEL


def _office_type(content: bytes) -> FileType | str:
    try:
        with ZipFile(BytesIO(content)) as archive:
            names = set(archive.namelist())
    except BadZipFile:
        return ZIP_LABEL
    if OFFICE_MANIFEST not in names:
        return ZIP_LABEL
    for part, file_type in OFFICE_MAIN_PARTS.items():
        if part in names:
            return file_type
    return ZIP_LABEL


def _check_length(file_name: str, file_type: FileType, content: bytes) -> int | None:
    """Số trang của PDF và số dòng của bảng tính phải trong giới hạn. Trả số trang của PDF."""
    try:
        if file_type is FileType.PDF:
            page_count = count_pdf_pages(content)
            if page_count > MAX_PDF_PAGES:
                raise _too_long(file_name, Message(f"{page_count} trang", f"{page_count} pages"))
            return page_count
        if file_type is FileType.XLSX:
            row_count = count_xlsx_data_rows(content)
            if row_count > MAX_XLSX_DATA_ROWS:
                rows_vi = f"{row_count:,}".replace(",", ".")
                raise _too_long(file_name, Message(f"{rows_vi} dòng", f"{row_count:,} rows"))
    except AppError:
        raise
    except SheetRowsExceededError as error:
        limit_vi = f"{MAX_XLSX_RAW_ROWS:,}".replace(",", ".")
        amount = Message(
            f"hơn {limit_vi} dòng kể cả dòng trống", f"more than {MAX_XLSX_RAW_ROWS:,} rows including blank ones"
        )
        raise _too_long(file_name, amount) from error
    except Exception as error:
        # Đúng chữ ký nhưng thư viện không mở được (tệp hỏng, có mật khẩu) — cũng là tệp không hợp lệ
        logger.info("Không mở được tệp %s để đếm trang / dòng: %s", file_type, error)
        raise _invalid_file(file_type.extension, file_type, len(content)) from error
    return None


def oversize_error(size_bytes: int) -> AppError:
    """Lỗi "Tệp không hợp lệ…" khi chỉ biết cỡ thân yêu cầu, chưa đọc được tệp nên chưa biết loại."""
    return _invalid_file("", UNKNOWN_LABEL, size_bytes)


def _too_long(file_name: str, amount: Message) -> AppError:
    return AppError(400, "MSG-120", {"ten_tep": file_name, "so_luong": amount})


def _invalid_file(extension: str, detected: FileType | str | Message, size_bytes: int) -> AppError:
    params: dict[str, object] = {
        "danh_sach": ACCEPTED_TYPES,
        "toi_da": MAX_FILE_BYTES // BYTES_PER_MB,
        "duoi_that": _describe_actual(extension, detected),
        "kich_thuoc": _megabytes(size_bytes),
    }
    return AppError(400, "MSG-84", params)


def _describe_actual(extension: str, detected: FileType | str | Message) -> str | Message:
    """Tệp người dùng chọn là gì: đuôi tệp, kèm loại nội dung thật khi hai thứ lệch nhau."""
    extension_label = extension.removeprefix(".").upper()
    if not extension_label:
        extension_label = "?"
    if isinstance(detected, Message):
        return Message(f"{extension_label} ({detected.vi})", f"{extension_label} ({detected.en})")
    if detected == extension_label:
        return extension_label
    return Message(
        f"{extension_label} nhưng nội dung là {detected}", f"{extension_label} but the content is {detected}"
    )


def _megabytes(size_bytes: int) -> Message:
    """Dung lượng tính bằng MB, một chữ số thập phân, làm tròn lên — tệp vượt trần 1 byte vẫn hiện lớn hơn trần."""
    return decimal_message(math.ceil(size_bytes * 10 / BYTES_PER_MB) / 10)
