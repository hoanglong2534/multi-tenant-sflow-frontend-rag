"""Kiểu dữ liệu của bước nạp tài liệu: loại tệp, trạng thái và giai đoạn xử lý, lý do thất bại, khối chữ bóc ra từ
tệp và đoạn sau khi chia."""

from dataclasses import dataclass
from enum import StrEnum

from sflow_rag.ingestion.text_tools import embedding_title


class FileType(StrEnum):
    """Bốn loại tệp tri thức được nhận — giá trị lưu thẳng vào cột loại tệp."""

    PDF = "PDF"
    DOCX = "DOCX"
    TXT = "TXT"
    XLSX = "XLSX"

    @property
    def extension(self) -> str:
        """Đuôi tệp đúng của loại này, viết thường, có dấu chấm."""
        return "." + self.value.lower()


class ProcessingStatus(StrEnum):
    """Trạng thái xử lý của tài liệu và của từng tệp — cùng bốn giá trị ở hai cột trạng thái."""

    UPLOADED = "UPLOADED"
    """Chờ xử lý — với tệp, đây chính là việc đang nằm trong hàng đợi."""
    PROCESSING = "PROCESSING"
    INDEXED = "INDEXED"
    """Dùng được để trả lời."""
    FAILED = "FAILED"


class IndexStage(StrEnum):
    """Năm giai đoạn đánh chỉ mục một tệp, theo thứ tự."""

    EXTRACT = "EXTRACT"
    CHUNK = "CHUNK"
    EMBED = "EMBED"
    INDEX = "INDEX"
    ACTIVATE = "ACTIVATE"


class FailureReason(StrEnum):
    """Lý do tệp thất bại khi đánh chỉ mục — giá trị lưu thẳng vào cột lý do thất bại."""

    SCANNED = "SCANNED"
    """PDF chỉ là ảnh quét, không có chữ để bóc."""
    CHUNK_LIMIT = "CHUNK_LIMIT"
    """Kho tri thức vượt trần số đoạn của gói."""
    RETRY_EXHAUSTED = "RETRY_EXHAUSTED"
    """Lỗi tạm thời lặp lại quá số lần thử."""
    TOO_LARGE = "TOO_LARGE"
    """Quá số trang hoặc số dòng cho phép."""
    UNREADABLE = "UNREADABLE"
    """Tệp hỏng, có mật khẩu hoặc không có chữ nào."""


class ExtractionError(Exception):
    """Không bóc được chữ từ tệp — tệp chuyển thất bại với `reason`, không thử lại."""

    def __init__(self, reason: FailureReason, detail: str) -> None:
        super().__init__(f"{reason}: {detail}")
        self.reason = reason
        self.detail = detail


class BlockKind(StrEnum):
    """Loại một khối chữ bóc ra từ tệp."""

    HEADING = "HEADING"
    """Tiêu đề mục — mở một mục mới."""
    TEXT = "TEXT"
    """Đoạn văn hoặc dòng gạch đầu dòng — chia nhỏ theo câu khi đóng gói đoạn."""
    ROW = "ROW"
    """Một dòng bảng đã viết thành "Cột: giá trị; …" — không cắt giữa dòng."""


@dataclass(frozen=True)
class Block:
    """Một khối chữ theo đúng thứ tự trong tệp."""

    kind: BlockKind
    text: str
    page: int | None = None
    """Trang chứa khối, đếm từ 1; chỉ PDF có."""
    heading_rank: int | None = None
    """Cấp của tiêu đề, số nhỏ là cấp cao (Phần 1, Chương 2, Mục 3, Điều 4…); chỉ khối tiêu đề có."""
    row_number: int | None = None
    """Số dòng trên trang tính, như Excel hiện; chỉ dòng của bảng tính có."""


@dataclass(frozen=True)
class ExtractedDocument:
    """Chữ bóc được từ một tệp."""

    blocks: list[Block]
    page_count: int | None = None
    """Số trang; chỉ PDF có."""


@dataclass(frozen=True)
class Chunk:
    """Một đoạn tri thức sau khi chia — đơn vị được nhúng, tìm kiếm và trích dẫn."""

    seq: int
    """Số thứ tự trong tệp, đếm từ 1."""
    content: str
    section_path: str | None
    """Vị trí mục, ví dụ "Chương II › Điều 5" hoặc "Định mức theo quý › Dòng 2–21"; `None` khi tài liệu không có mục."""
    page_from: int | None
    page_to: int | None
    flagged: bool
    """Đoạn có câu giống lời ra lệnh cho trợ lý — cảnh báo người quản lý kho, không đưa cho mô hình."""

    def embedding_text(self, document_name: str) -> str:
        """Chữ đem nhúng: tiền tố "Tên tài liệu › vị trí mục" rồi nội dung — giúp tìm đúng mục. Tên đã bỏ phần ghi chú
        trong ngoặc và ngày tháng (`embedding_title`)."""
        title = embedding_title(document_name)
        prefix = title if self.section_path is None else f"{title} › {self.section_path}"
        return f"{prefix}\n{self.content}"
