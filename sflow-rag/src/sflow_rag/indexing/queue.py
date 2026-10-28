"""Câu SQL của hàng đợi đánh chỉ mục trên CSDL một doanh nghiệp: nhận một việc, xếp lại việc bị bỏ dở.

Người gọi tự xác nhận giao dịch (bể kết nối xác nhận khi ra khỏi khối `with`). Nhận việc phải xác nhận ngay, trước khi
xử lý — xử lý có thể kéo dài nhiều phút, không giữ khoá dòng suốt thời gian đó.
"""

from dataclasses import dataclass, replace
from datetime import datetime

from psycopg.rows import class_row, scalar_row

from sflow_rag.ingestion.model import FileType
from sflow_rag.tenancy.pools import TenantConnection

CLAIM_SQL = """
WITH next_file AS (
  SELECT id
  FROM knowledge_files
  WHERE status = 'UPLOADED' AND (next_attempt_at IS NULL OR next_attempt_at <= now())
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
UPDATE knowledge_files AS f
SET status = 'PROCESSING', claimed_at = now(), attempt_count = f.attempt_count + 1, current_stage = NULL,
    next_attempt_at = NULL, updated_at = now()
FROM next_file
WHERE f.id = next_file.id
RETURNING f.id AS file_id, f.document_id, f.generation, f.file_name, f.file_type, f.file_url,
          f.attempt_count AS attempt
"""
"""Nhận tệp chờ lâu nhất đã tới lượt; dòng đang bị luồng khác khoá thì bỏ qua, lấy dòng kế."""

MARK_DOCUMENT_PROCESSING_SQL = """
UPDATE knowledge_documents SET status = 'PROCESSING' WHERE id = %s AND active_file_id IS NULL
"""
"""Tài liệu chưa có tệp dùng được thì đổi trạng thái theo tệp; tài liệu đang thay tệp vẫn giữ trạng thái dùng được."""

REQUEUE_SQL = """
UPDATE knowledge_files
SET status = 'UPLOADED', claimed_at = NULL, current_stage = NULL,
    attempt_count = GREATEST(attempt_count - 1, 0), updated_at = now()
WHERE status = 'PROCESSING' AND (%(cutoff)s::timestamptz IS NULL OR claimed_at < %(cutoff)s::timestamptz)
RETURNING document_id
"""
"""Đưa tệp đang xử lý dở về hàng đợi. Lần chạy bị cắt ngang không tính vào số lần thử — lỗi không do tệp."""

REQUEUE_DOCUMENTS_SQL = """
UPDATE knowledge_documents SET status = 'UPLOADED'
WHERE id = ANY(%s) AND active_file_id IS NULL AND status = 'PROCESSING'
"""
"""Tài liệu của các tệp vừa xếp lại về trạng thái chờ xử lý."""


@dataclass(frozen=True)
class IndexJob:
    """Một việc đánh chỉ mục: một tệp của một tài liệu."""

    file_id: int
    document_id: int
    generation: int
    """Thế hệ tệp của tài liệu, đếm từ 1 — thay tệp thì tăng."""
    file_name: str
    file_type: FileType
    file_url: str
    """Đường dẫn tương đối trong kho tệp."""
    attempt: int
    """Lần thử này, đếm từ 1."""


def claim_next(connection: TenantConnection) -> IndexJob | None:
    """Nhận một việc và đánh dấu đang xử lý; `None` khi không còn việc tới lượt."""
    with connection.cursor(row_factory=class_row(IndexJob)) as cursor:
        job = cursor.execute(CLAIM_SQL).fetchone()
    if job is None:
        return None
    connection.execute(MARK_DOCUMENT_PROCESSING_SQL, (job.document_id,))
    return replace(job, file_type=FileType(job.file_type))  # cột lưu chuỗi, đổi về kiểu liệt kê


def requeue_interrupted(connection: TenantConnection, claimed_before: datetime | None) -> int:
    """Xếp lại tệp đang xử lý dở: chỉ tệp nhận trước mốc `claimed_before`, hoặc mọi tệp khi `None`.

    Returns:
        số tệp đã xếp lại.
    """
    with connection.cursor(row_factory=scalar_row) as cursor:
        document_ids = [int(value) for value in cursor.execute(REQUEUE_SQL, {"cutoff": claimed_before}).fetchall()]
    if document_ids:
        connection.execute(REQUEUE_DOCUMENTS_SQL, (document_ids,))
    return len(document_ids)
