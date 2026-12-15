"""Câu SQL của bước đánh chỉ mục trên CSDL một doanh nghiệp: lịch sử lần thử, giai đoạn đang chạy, ghi đoạn và véc-tơ,
kích hoạt tệp mới trong một giao dịch, hẹn thử lại, đánh dấu thất bại, nhật ký mức dùng mô hình.

Mỗi hàm chạy trong giao dịch của kết nối được truyền vào; nơi gọi quyết khi nào xác nhận.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import timedelta

from pgvector import Vector
from psycopg.rows import class_row, scalar_row

from sflow_rag.indexing.queue import IndexJob, set_document_status_if_inactive
from sflow_rag.ingestion.model import Chunk, FailureReason, IndexStage
from sflow_rag.tenancy.pools import TenantConnection

MAX_ERROR_DETAIL_CHARS = 1000
"""Độ dài tối đa chi tiết lỗi kỹ thuật lưu cùng tệp — bằng độ dài cột; không bao giờ trả cho giao diện."""


@dataclass(frozen=True)
class JobContext:
    """Những gì bước đánh chỉ mục cần biết về tài liệu của tệp đang xử lý."""

    doc_name: str
    content_hash: str | None
    """Băm nội dung của chính tệp đang xử lý."""
    active_file_id: int | None
    """Tệp đang phục vụ của tài liệu; `None` khi chưa có tệp nào dùng được."""
    active_content_hash: str | None
    active_index_version: str | None

    def can_reuse_active(self, index_version: str) -> bool:
        """Tệp mới giống hệt tệp đang phục vụ và tệp đó đã đánh chỉ mục bằng phiên bản hiện hành — chép véc-tơ sẵn
        có thay vì gọi dịch vụ nhúng."""
        return (
            self.active_file_id is not None
            and self.content_hash is not None
            and self.content_hash == self.active_content_hash
            and self.active_index_version == index_version
        )


def fetch_int(connection: TenantConnection, sql: str, params: tuple[object, ...] | dict[str, object] = ()) -> int:
    """Chạy câu trả đúng một số nguyên (tổng, đếm, khoá vừa tạo)."""
    with connection.cursor(row_factory=scalar_row) as cursor:
        value = cursor.execute(sql, params).fetchone()
    if value is None:
        raise RuntimeError(f"Câu SQL không trả giá trị: {sql.split()[0]}")
    return int(value)


def start_run(connection: TenantConnection, job: IndexJob) -> int:
    """Ghi một dòng lịch sử cho lần thử này, kết quả "đang chạy". Trả khoá dòng lịch sử."""
    sql = """
        INSERT INTO knowledge_index_runs (file_id, attempt_no, started_at, result)
        VALUES (%s, %s, clock_timestamp(), 'RUNNING') RETURNING id
    """
    return fetch_int(connection, sql, (job.file_id, job.attempt))


def finish_run(
    connection: TenantConnection,
    run_id: int,
    result: str,
    stopped_stage: IndexStage | None = None,
    reason: str | None = None,
) -> None:
    """Đóng dòng lịch sử: kết quả `SUCCESS` · `RETRY` · `FAILED`, giai đoạn dừng và lý do nếu có."""
    sql = """
        UPDATE knowledge_index_runs SET finished_at = clock_timestamp(), result = %s, stopped_stage = %s, reason = %s
        WHERE id = %s
    """
    connection.execute(sql, (result, stopped_stage, reason, run_id))


class ClaimLostError(Exception):
    """Việc đã bị bộ quét bù coi là bỏ dở và giao cho lượt khác — lượt cũ phải dừng, không ghi gì thêm."""


def owns_claim(connection: TenantConnection, job: IndexJob) -> bool:
    """Lượt chạy này còn giữ việc không: tệp còn đang xử lý và dòng lịch sử của lượt này còn "đang chạy" (bộ xếp lại
    việc bỏ dở đóng dòng đó). Khoá dòng tệp rồi dòng lịch sử tới hết giao dịch — cùng thứ tự với bộ xếp lại, để hai bên
    không chờ khoá của nhau — nên không ai giao lại việc giữa lúc lượt này đang ghi."""
    file_sql = "SELECT 1 FROM knowledge_files WHERE id = %s AND status = 'PROCESSING' FOR UPDATE"
    if connection.execute(file_sql, (job.file_id,)).fetchone() is None:
        return False
    run_sql = "SELECT 1 FROM knowledge_index_runs WHERE id = %s AND result = 'RUNNING' FOR UPDATE"
    return connection.execute(run_sql, (job.run_id,)).fetchone() is not None


def hold_claim(connection: TenantConnection, job: IndexJob) -> None:
    """Như `owns_claim`, nhưng mất việc thì báo lỗi để lượt chạy dừng hẳn.

    Raises:
        ClaimLostError: việc đã được giao cho lượt khác.
    """
    if not owns_claim(connection, job):
        raise ClaimLostError(f"tệp {job.file_id}: lần chạy {job.run_id} đã bị coi là bỏ dở và giao cho lượt khác")


def set_stage(connection: TenantConnection, file_id: int, stage: IndexStage) -> None:
    """Ghi giai đoạn đang chạy — giao diện hỏi lại mỗi 5 giây để hiện tiến trình — và làm mới mốc nhận việc."""
    sql = """
        UPDATE knowledge_files SET current_stage = %s, claimed_at = now(), updated_at = now()
        WHERE id = %s AND status = 'PROCESSING'
    """
    connection.execute(sql, (stage, file_id))


def keep_claim(connection: TenantConnection, file_id: int) -> None:
    """Làm mới mốc nhận việc của tệp đang xử lý — việc còn chạy thì không bị bộ quét bù coi là bỏ dở sau 15 phút."""
    sql = "UPDATE knowledge_files SET claimed_at = now() WHERE id = %s AND status = 'PROCESSING'"
    connection.execute(sql, (file_id,))


def load_job_context(connection: TenantConnection, file_id: int) -> JobContext | None:
    """Tài liệu và tệp đang phục vụ của tệp; `None` khi tệp không còn (tài liệu bị xoá trong lúc chờ)."""
    sql = """
        SELECT d.doc_name, f.content_hash, a.id AS active_file_id, a.content_hash AS active_content_hash,
               a.index_version AS active_index_version
        FROM knowledge_files f
        JOIN knowledge_documents d ON d.id = f.document_id
        LEFT JOIN knowledge_files a ON a.id = d.active_file_id
        WHERE f.id = %s
    """
    with connection.cursor(row_factory=class_row(JobContext)) as cursor:
        return cursor.execute(sql, (file_id,)).fetchone()


KNOWLEDGE_QUOTA_LOCK = 7_310_001
"""Khoá tư vấn của kho tri thức trong CSDL doanh nghiệp. Mỗi doanh nghiệp một CSDL nên một số cố định là đủ."""


def lock_knowledge_quota(connection: TenantConnection) -> None:
    """Giữ khoá kho tri thức tới hết giao dịch: bước kiểm hạn mức (dung lượng, số đoạn) và bước ghi phải nằm dưới khoá
    này, để hai yêu cầu hay hai bộ chạy nền — kể cả ở hai bản sao rag-service — không cùng lọt qua trần."""
    connection.execute("SELECT pg_advisory_xact_lock(%s)", (KNOWLEDGE_QUOTA_LOCK,))


def discard_chunks(connection: TenantConnection, file_id: int) -> None:
    """Xoá các đoạn đã ghi của một tệp không được kích hoạt."""
    connection.execute("DELETE FROM knowledge_chunks WHERE file_id = %s", (file_id,))


def active_chunk_total(connection: TenantConnection, except_document_id: int | None = None) -> int:
    """Tổng số đoạn của các tài liệu đang dùng được, có thể trừ một tài liệu (tài liệu đang thay tệp — số đoạn cũ của
    nó sẽ được thay bằng số đoạn mới)."""
    sql = """
        SELECT COALESCE(SUM(chunk_count), 0) FROM knowledge_documents
        WHERE active_file_id IS NOT NULL AND (%(skip)s::bigint IS NULL OR id <> %(skip)s::bigint)
    """
    return fetch_int(connection, sql, {"skip": except_document_id})


def write_chunks(
    connection: TenantConnection,
    file_id: int,
    chunks: Sequence[Chunk],
    vectors: Sequence[list[float]],
    index_version: str,
) -> None:
    """Ghi các đoạn và véc-tơ của tệp. Đoạn của tệp chưa kích hoạt không ai tìm thấy, vì truy xuất chỉ đọc tệp đang
    phục vụ. Xoá đoạn cũ của chính tệp này trước — lần thử trước có thể đã ghi dở."""
    connection.execute("DELETE FROM knowledge_chunks WHERE file_id = %s", (file_id,))
    sql = """
        INSERT INTO knowledge_chunks
          (file_id, seq, section_path, page_from, page_to, content, flagged, embedding, embedding_model)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    """
    rows = [
        (
            file_id,
            chunk.seq,
            chunk.section_path,
            chunk.page_from,
            chunk.page_to,
            chunk.content,
            chunk.flagged,
            Vector(vector),
            index_version,
        )
        for chunk, vector in zip(chunks, vectors, strict=True)
    ]
    with connection.cursor() as cursor:
        cursor.executemany(sql, rows)


def copy_chunks(connection: TenantConnection, from_file_id: int, to_file_id: int) -> int:
    """Chép nguyên các đoạn và véc-tơ của tệp đang phục vụ sang tệp mới có cùng nội dung. Trả số đoạn đã chép."""
    connection.execute("DELETE FROM knowledge_chunks WHERE file_id = %s", (to_file_id,))
    sql = """
        INSERT INTO knowledge_chunks
          (file_id, seq, section_path, page_from, page_to, content, flagged, embedding, embedding_model)
        SELECT %s, seq, section_path, page_from, page_to, content, flagged, embedding, embedding_model
        FROM knowledge_chunks WHERE file_id = %s
    """
    return connection.execute(sql, (to_file_id, from_file_id)).rowcount


def activate(connection: TenantConnection, job: IndexJob, chunk_count: int, index_version: str) -> list[str]:
    """Kích hoạt tệp mới: xoá mọi tệp khác của tài liệu (đoạn của chúng xoá theo), tệp mới thành tệp đang phục vụ.

    Gọi trong **một giao dịch** — trước khi xác nhận, câu hỏi chỉ thấy đoạn của tệp cũ; sau đó chỉ thấy đoạn mới.

    Returns:
        đường dẫn tệp gốc của các tệp cũ — xoá khỏi đĩa sau khi giao dịch xác nhận.
    """
    delete_sql = "DELETE FROM knowledge_files WHERE document_id = %s AND id <> %s RETURNING file_url"
    with connection.cursor(row_factory=scalar_row) as cursor:
        old_urls = [str(url) for url in cursor.execute(delete_sql, (job.document_id, job.file_id)).fetchall()]
    file_sql = """
        UPDATE knowledge_files
        SET status = 'INDEXED', current_stage = NULL, index_version = %s, chunk_count = %s, activated_at = now(),
            failure_reason = NULL, error_detail = NULL, next_attempt_at = NULL, claimed_at = NULL, updated_at = now()
        WHERE id = %s
    """
    connection.execute(file_sql, (index_version, chunk_count, job.file_id))
    document_sql = """
        UPDATE knowledge_documents SET active_file_id = %s, status = 'INDEXED', chunk_count = %s, indexed_at = now()
        WHERE id = %s
    """
    connection.execute(document_sql, (job.file_id, chunk_count, job.document_id))
    return old_urls


def schedule_retry(
    connection: TenantConnection,
    job: IndexJob,
    stage: IndexStage,
    delay: timedelta,
    detail: str,
    *,
    refund_attempt: bool = False,
) -> None:
    """Đưa tệp về hàng đợi với mốc thử lại; giữ giai đoạn đã dừng để giao diện hiện. Tài liệu chưa có tệp dùng
    được cũng về chờ xử lý. `refund_attempt` = lần thử này không tính (lần nhận việc kế tiếp mang lại cùng số)."""
    file_sql = """
        UPDATE knowledge_files
        SET status = 'UPLOADED', current_stage = %s, next_attempt_at = now() + %s, claimed_at = NULL,
            error_detail = %s, attempt_count = attempt_count - %s, updated_at = now()
        WHERE id = %s
    """
    refund = 1 if refund_attempt else 0
    connection.execute(file_sql, (stage, delay, detail[:MAX_ERROR_DETAIL_CHARS], refund, job.file_id))
    set_document_status_if_inactive(connection, job.document_id, "UPLOADED")


def mark_failed(
    connection: TenantConnection,
    job: IndexJob,
    reason: FailureReason,
    stage: IndexStage,
    detail: str,
    chunk_count: int | None = None,
) -> None:
    """Tệp thất bại kèm lý do. `chunk_count` là số đoạn tệp cần khi thất bại vì vượt trần — để điền câu báo.
    Tài liệu chưa có tệp dùng được thì cũng thất bại; tài liệu đang thay tệp vẫn dùng tệp cũ."""
    file_sql = """
        UPDATE knowledge_files
        SET status = 'FAILED', failure_reason = %s, current_stage = %s, error_detail = %s, chunk_count = %s,
            next_attempt_at = NULL, claimed_at = NULL, updated_at = now()
        WHERE id = %s
    """
    values = (reason, stage, detail[:MAX_ERROR_DETAIL_CHARS], chunk_count, job.file_id)
    connection.execute(file_sql, values)
    set_document_status_if_inactive(connection, job.document_id, "FAILED")
