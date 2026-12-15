"""Mô hình thân yêu cầu và phản hồi của các điểm cuối kho tri thức — tên trường khớp kiểu dữ liệu của giao diện."""

from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from typing import Annotated

from pydantic import Field, StringConstraints

from sflow_rag.common.envelope import CamelModel
from sflow_rag.indexing.queue import MAX_ATTEMPTS
from sflow_rag.ingestion.model import FailureReason, FileType, IndexStage, ProcessingStatus


class ScopeType(StrEnum):
    """Ai được đọc tài liệu: toàn doanh nghiệp, một đơn vị và các đơn vị con, hoặc người giữ một vai trò."""

    ALL = "ALL"
    DEPARTMENT = "DEPARTMENT"
    ROLE = "ROLE"


NO_CONTROL_CHARS = r"^[^\x00-\x1f\x7f]*$"
"""Không có ký tự điều khiển — PostgreSQL không lưu được ký tự NUL, các ký tự khác thì không in ra được."""

NO_CONTROL_CHARS_EXCEPT_LINES = r"^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*$"
"""Như trên nhưng cho phép xuống dòng và tab — mô tả được viết nhiều dòng."""

DocumentName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=3, max_length=255, pattern=NO_CONTROL_CHARS)
]
"""Tên tài liệu: bỏ khoảng trắng hai đầu, 3–255 ký tự, không có ký tự điều khiển."""

Description = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=1000, pattern=NO_CONTROL_CHARS_EXCEPT_LINES)
]
"""Mô tả tài liệu: bỏ khoảng trắng hai đầu, tối đa 1.000 ký tự, không có ký tự điều khiển trừ xuống dòng và tab."""


class ScopeInput(CamelModel):
    """Phạm vi đọc gửi lên khi tải tài liệu hoặc đổi phạm vi."""

    scope_type: ScopeType = Field(default=ScopeType.ALL, description="Ai được đọc")
    scope_dept_id: int | None = Field(default=None, description="Đơn vị được đọc — bắt buộc khi phạm vi theo đơn vị")
    scope_role_id: int | None = Field(default=None, description="Vai trò được đọc — bắt buộc khi phạm vi theo vai trò")


class DocumentInfoInput(CamelModel):
    """Tên và mô tả gửi lên khi sửa tài liệu."""

    doc_name: DocumentName = Field(description="Tên tài liệu, cũng là tên trợ lý trích dẫn khi trả lời")
    description: Description | None = Field(default=None, description="Mô tả nội dung; bỏ trống được")


class UploadMeta(ScopeInput, DocumentInfoInput):
    """Phần `meta` của yêu cầu tải tài liệu lên — chuỗi JSON đi kèm tệp: tên, mô tả và phạm vi đọc."""


class NamedRef(CamelModel):
    """Một đối tượng gọn: khoá và tên hiển thị."""

    id: int
    name: str


class KnowledgeScope(CamelModel):
    """Phạm vi được đọc một tài liệu."""

    scope_type: ScopeType
    department: NamedRef | None = Field(description="Đơn vị được đọc khi phạm vi theo đơn vị; `null` với loại khác")
    role: NamedRef | None = Field(description="Vai trò được đọc khi phạm vi theo vai trò; `null` với loại khác")


class KnowledgeProgress(CamelModel):
    """Tiến trình đánh chỉ mục ngay lúc này."""

    stage: IndexStage | None = Field(
        description="Giai đoạn đang chạy hoặc đã dừng; `null` khi chưa bắt đầu hoặc đã xong"
    )
    attempt: int = Field(description="Lần thử hiện tại, đếm từ 1; 0 khi chưa chạy lần nào")
    max_attempts: int = Field(default=MAX_ATTEMPTS, description="Số lần thử tối đa")
    next_retry_at: datetime | None = Field(description="Mốc tự thử lại kế tiếp; `null` khi không đang chờ thử lại")


class KnowledgeFailure(CamelModel):
    """Lý do xử lý lỗi kèm tham số điền vào câu báo tương ứng của giao diện."""

    reason: FailureReason
    params: dict[str, str | int] = Field(
        description="Tham số câu báo theo tên chỗ điền của giao diện (camelCase), ví dụ `tenTep`, `tenTaiLieu`"
    )


class KnowledgeReplacement(CamelModel):
    """Bản tệp mới đang xử lý để thay bản đang dùng — bản cũ vẫn phục vụ tới khi bản mới dùng được."""

    file_name: str
    file_type: FileType
    file_size: int = Field(description="Dung lượng, byte")
    status: ProcessingStatus
    progress: KnowledgeProgress
    failure: KnowledgeFailure | None
    created_at: datetime


class KnowledgeRow(CamelModel):
    """Một dòng tài liệu — dùng chung cho bảng kho tri thức, trang chi tiết và phản hồi khi tải lên."""

    id: int
    doc_name: str
    description: str | None
    file_name: str = Field(description="Tên tệp gốc của tệp đang dùng, hoặc của tệp đầu tiên khi chưa có tệp dùng được")
    file_type: FileType
    file_size: int = Field(description="Dung lượng, byte")
    scope: KnowledgeScope
    status: ProcessingStatus
    progress: KnowledgeProgress
    chunk_count: int | None = Field(description="Số đoạn; `null` khi chưa đánh chỉ mục xong lần nào")
    flagged_chunk_count: int = Field(description="Số đoạn bị gắn cờ nghi chứa câu ra lệnh cho trợ lý")
    failure: KnowledgeFailure | None
    uploaded_by: NamedRef
    created_at: datetime
    indexed_at: datetime | None
    replacement: KnowledgeReplacement | None


class RunResult(StrEnum):
    """Kết quả một lần thử đánh chỉ mục như giao diện hiện: đang chạy · chờ bắt đầu · xong · lỗi tạm · lỗi hẳn."""

    RUNNING = "RUNNING"
    WAITING = "WAITING"
    """Lần thử kế tiếp đã hẹn giờ nhưng chưa bắt đầu."""
    SUCCESS = "SUCCESS"
    RETRY = "RETRY"
    FAILED = "FAILED"


class KnowledgeRun(CamelModel):
    """Một dòng lịch sử xử lý — một lần thử."""

    attempt: int = Field(description="Lần thử, đếm từ 1; đặt lại về 1 sau khi bấm xử lý lại")
    for_replacement: bool = Field(description="`true` khi lần thử xử lý bản tệp mới đang thay bản đang dùng")
    started_at: datetime = Field(description="Lúc bắt đầu — nằm ở tương lai với lần thử đang chờ")
    ended_at: datetime | None
    stopped_stage: IndexStage | None = Field(description="Giai đoạn dừng lại; `null` khi chạy hết hoặc chưa bắt đầu")
    result: RunResult
    reason: str | None = Field(description="Lý do dừng: dịch vụ bận hoặc một lý do thất bại; `null` khi không dừng")


class KnowledgeDetail(KnowledgeRow):
    """Chi tiết một tài liệu: dòng tài liệu cộng số trang, phiên bản chỉ mục và lịch sử các lần thử."""

    page_count: int | None = Field(description="Số trang — chỉ với tệp PDF")
    index_version: str | None = Field(description="Phiên bản chỉ mục của tệp đang dùng; `null` khi chưa dùng được")
    current_index_version: str = Field(description="Phiên bản chỉ mục hiện hành — khác thì cần đánh chỉ mục lại")
    runs: list[KnowledgeRun] = Field(description="Các lần thử, mới nhất trước")


class KnowledgeChunk(CamelModel):
    """Một đoạn của tệp đang dùng."""

    seq: int = Field(description="Số thứ tự đoạn trong tài liệu, đếm từ 1")
    position: str | None = Field(description="Vị trí trong tài liệu, ví dụ `Chương I › Điều 2`; `null` khi không có")
    page: int | None = Field(description="Trang bắt đầu; `null` với loại tệp không có trang")
    content: str
    flagged: bool = Field(description="`true` khi đoạn bị gắn cờ nghi chứa câu ra lệnh cho trợ lý")


class KnowledgeSummary(CamelModel):
    """Số liệu đầu trang kho tri thức — không theo bộ lọc."""

    total: int = Field(description="Tổng số tài liệu")
    indexed: int = Field(description="Số tài liệu dùng được")
    processing: int = Field(description="Số tài liệu chờ hoặc đang xử lý")
    failed: int = Field(description="Số tài liệu lỗi")
    package_name: str
    chunk_used: int = Field(description="Số đoạn của các tài liệu đang dùng được")
    chunk_limit: int | None = Field(description="Trần số đoạn của gói; `null` = không giới hạn")
    ai_call_used: int = Field(description="Lượt hỏi trợ lý trong tháng hiện tại")
    ai_call_limit: int | None = Field(description="Hạn mức lượt hỏi mỗi tháng; `null` = không giới hạn")
    uses_own_key: bool = Field(description="`true` khi doanh nghiệp dùng khoá mô hình riêng")
    storage_used_mb: float = Field(description="Dung lượng đã dùng (tài liệu tri thức và tệp đính kèm đơn), MB")
    storage_limit_mb: int | None = Field(description="Hạn mức dung lượng của gói, MB; `null` = không giới hạn")


@dataclass(frozen=True)
class DocumentFilters:
    """Bộ lọc của bảng kho tri thức; danh sách rỗng là không lọc theo trường đó."""

    statuses: list[str] = field(default_factory=list)
    stages: list[str] = field(default_factory=list)
    """Giai đoạn đang chạy — chỉ khớp tài liệu đang chờ hoặc đang xử lý."""
    scope_types: list[str] = field(default_factory=list)
    file_types: list[str] = field(default_factory=list)
    """Loại của tệp đang dùng, hoặc của tệp đang chờ khi chưa có tệp dùng được."""
    flagged_only: bool = False
    q: str | None = None
    """Từ khoá tìm trong tên và mô tả, không phân biệt hoa thường và dấu."""
