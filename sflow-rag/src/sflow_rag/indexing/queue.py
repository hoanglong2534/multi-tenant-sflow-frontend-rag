"""Câu SQL của hàng đợi đánh chỉ mục trên CSDL một doanh nghiệp: nhận một việc, xếp lại việc bị bỏ dở.

Người gọi tự xác nhận giao dịch (bể kết nối xác nhận khi ra khỏi khối `with`). Nhận việc phải xác nhận ngay, trước khi
xử lý — xử lý có thể kéo dài nhiều phút, không giữ khoá dòng suốt thời gian đó.
"""

from dataclasses import dataclass, replace
from datetime import datetime

from psycopg.rows import class_row

from sflow_rag.ingestion.model import FileType
from sflow_rag.tenancy.pools import TenantConnection

MAX_ATTEMPTS = 3
"""Số lần thử tối đa của một tệp khi dịch vụ mô hình lỗi tạm thời. Lần chạy bị cắt ngang đếm riêng."""

MAX_INTERRUPTIONS = 5
"""Số lần xử lý một tệp bị cắt ngang (tiến trình tắt, treo quá hạn) tối đa — tệp lần nào cũng làm sập tiến trình thì
dừng ở đây, không xử lý lại mãi. Cao hơn số lần thử vì phần lớn lần bị cắt ngang không do tệp."""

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

REQUEUE_SQL = """
UPDATE knowledge_files
SET status = CASE WHEN interrupt_count + 1 >= %(max)s THEN 'FAILED' ELSE 'UPLOADED' END,
    failure_reason = CASE WHEN interrupt_count + 1 >= %(max)s THEN 'RETRY_EXHAUSTED' END,
    attempt_count = CASE WHEN interrupt_count + 1 >= %(max)s THEN attempt_count ELSE attempt_count - 1 END,
    interrupt_count = interrupt_count + 1,
    claimed_at = NULL, next_attempt_at = NULL, updated_at = now()
WHERE status = 'PROCESSING' AND (%(cutoff)s::timestamptz IS NULL OR claimed_at < %(cutoff)s::timestamptz)
RETURNING id AS file_id, document_id, status
"""
"""Xử lý tệp đang chạy dở. Lần chạy bị cắt ngang không tính vào số lần thử (lần nhận kế tiếp mang lại cùng số) mà
đếm riêng — tệp làm sập tiến trình mà không đếm thì bị xử lý lại mãi. Chưa tới trần thì về hàng đợi (giữ giai đoạn đã
dừng để giao diện hiện), tới trần thì thất bại vì hết số lần thử."""

CLOSE_RUNS_SQL = """
UPDATE knowledge_index_runs AS r
SET finished_at = clock_timestamp(), result = %(result)s, reason = %(reason)s, stopped_stage = f.current_stage
FROM knowledge_files AS f
WHERE f.id = r.file_id AND r.file_id = ANY(%(file_ids)s) AND r.result = 'RUNNING'
"""
"""Đóng dòng lịch sử "đang chạy" của các lần chạy bị cắt ngang."""

SET_DOCUMENTS_SQL = """
UPDATE knowledge_documents SET status = %(status)s
WHERE id = ANY(%(document_ids)s) AND active_file_id IS NULL AND status = 'PROCESSING'
"""
"""Tài liệu chưa có tệp dùng được đổi trạng thái theo tệp vừa xử lý lại."""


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
    run_id: int = 0
    """Khoá dòng lịch sử của lần chạy này — gán khi bắt đầu chạy; 0 khi chưa chạy."""


def claim_next(connection: TenantConnection) -> IndexJob | None:
    """Nhận một việc và đánh dấu đang xử lý; `None` khi không còn việc tới lượt."""
    with connection.cursor(row_factory=class_row(IndexJob)) as cursor:
        job = cursor.execute(CLAIM_SQL).fetchone()
    if job is None:
        return None
    set_document_status_if_inactive(connection, job.document_id, "PROCESSING")
    return replace(job, file_type=FileType(job.file_type))  # cột lưu chuỗi, đổi về kiểu liệt kê


@dataclass(frozen=True)
class _Interrupted:
    """Một tệp vừa được xử lý lại sau khi bị cắt ngang."""

    file_id: int
    document_id: int
    status: str
    """`UPLOADED` khi còn lượt thử, `FAILED` khi đã hết."""


def requeue_interrupted(connection: TenantConnection, claimed_before: datetime | None) -> int:
    """Xử lý lại tệp đang chạy dở: chỉ tệp nhận trước mốc `claimed_before`, hoặc mọi tệp khi `None` (lúc khởi động).

    Chưa tới trần số lần bị cắt ngang thì về hàng đợi, tới trần thì thất bại vì hết số lần thử; dòng lịch sử "đang chạy"
    được đóng.

    Returns:
        số tệp đã xử lý lại.
    """
    params = {"cutoff": claimed_before, "max": MAX_INTERRUPTIONS}
    with connection.cursor(row_factory=class_row(_Interrupted)) as cursor:
        interrupted = cursor.execute(REQUEUE_SQL, params).fetchall()
    requeued = [item for item in interrupted if item.status == "UPLOADED"]
    exhausted = [item for item in interrupted if item.status == "FAILED"]
    _close(connection, requeued, run_result="RETRY", run_reason="SERVICE_BUSY", document_status="UPLOADED")
    _close(connection, exhausted, run_result="FAILED", run_reason="RETRY_EXHAUSTED", document_status="FAILED")
    return len(interrupted)


def _close(
    connection: TenantConnection, files: list[_Interrupted], run_result: str, run_reason: str, document_status: str
) -> None:
    """Đóng dòng lịch sử và đổi trạng thái tài liệu của một nhóm tệp cùng kết cục."""
    if not files:
        return
    run_params = {"result": run_result, "reason": run_reason, "file_ids": [item.file_id for item in files]}
    connection.execute(CLOSE_RUNS_SQL, run_params)
    document_params = {"status": document_status, "document_ids": [item.document_id for item in files]}
    connection.execute(SET_DOCUMENTS_SQL, document_params)


def set_document_status_if_inactive(connection: TenantConnection, document_id: int, status: str) -> None:
    """Đổi trạng thái tài liệu theo tệp đang xử lý — chỉ khi tài liệu chưa có tệp dùng được; tài liệu đang thay tệp
    vẫn giữ trạng thái dùng được."""
    sql = "UPDATE knowledge_documents SET status = %s WHERE id = %s AND active_file_id IS NULL"
    connection.execute(sql, (status, document_id))
