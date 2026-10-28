"""Mô hình thân yêu cầu và phản hồi của các điểm cuối kho tri thức — tên trường khớp kiểu dữ liệu của giao diện."""

from datetime import datetime
from enum import StrEnum
from typing import Annotated

from pydantic import Field, StringConstraints

from sflow_rag.common.envelope import CamelModel
from sflow_rag.ingestion.model import FailureReason, FileType, IndexStage, ProcessingStatus

MAX_ATTEMPTS = 3
"""Số lần thử đánh chỉ mục tối đa của một tệp."""


class ScopeType(StrEnum):
    """Ai được đọc tài liệu: toàn doanh nghiệp, một đơn vị và các đơn vị con, hoặc người giữ một vai trò."""

    ALL = "ALL"
    DEPARTMENT = "DEPARTMENT"
    ROLE = "ROLE"


DocumentName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=255)]
"""Tên tài liệu: bỏ khoảng trắng hai đầu, 3–255 ký tự."""

Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
"""Mô tả tài liệu: bỏ khoảng trắng hai đầu, tối đa 1.000 ký tự."""


class UploadMeta(CamelModel):
    """Phần `meta` của yêu cầu tải tài liệu lên — chuỗi JSON đi kèm tệp."""

    doc_name: DocumentName = Field(description="Tên tài liệu, cũng là tên trợ lý trích dẫn khi trả lời")
    description: Description | None = Field(default=None, description="Mô tả nội dung; bỏ trống được")
    scope_type: ScopeType = Field(default=ScopeType.ALL, description="Ai được đọc")
    scope_dept_id: int | None = Field(default=None, description="Đơn vị được đọc — bắt buộc khi phạm vi theo đơn vị")
    scope_role_id: int | None = Field(default=None, description="Vai trò được đọc — bắt buộc khi phạm vi theo vai trò")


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
    params: dict[str, str | int] = Field(description="Tham số câu báo, ví dụ tên tệp, tên tài liệu")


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
