"""Câu SQL trên bảng tài liệu, tệp và đoạn tri thức trong CSDL của một doanh nghiệp. Chỉ đọc ghi bảng của rag-service;
dữ liệu khác (tên đơn vị, người dùng…) lấy qua API.

Mỗi hàm chạy trong giao dịch của kết nối được truyền vào; nơi gọi quyết khi nào xác nhận.
"""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime

from psycopg import sql
from psycopg.rows import class_row, scalar_row

from sflow_rag.common.errors import not_found
from sflow_rag.common.paging import PageRequest
from sflow_rag.common.text import contains_pattern
from sflow_rag.indexing.queue import set_document_status_if_inactive
from sflow_rag.indexing.store import active_chunk_total, fetch_int
from sflow_rag.knowledge.schemas import DocumentFilters
from sflow_rag.tenancy.pools import TenantConnection


@dataclass(frozen=True)
class DocumentRecord:
    """Một dòng tài liệu tri thức."""

    id: int
    doc_name: str
    description: str | None
    scope_type: str
    scope_dept_id: int | None
    scope_role_id: int | None
    status: str
    active_file_id: int | None
    """Tệp đang phục vụ câu trả lời; `None` khi chưa có tệp nào dùng được."""
    chunk_count: int | None
    indexed_at: datetime | None
    uploaded_by: int
    created_at: datetime


@dataclass(frozen=True)
class FileRecord:
    """Một tệp (một thế hệ) của tài liệu."""

    id: int
    document_id: int
    generation: int
    file_name: str
    file_url: str
    file_type: str
    file_size: int
    page_count: int | None
    status: str
    current_stage: str | None
    attempt_count: int
    next_attempt_at: datetime | None
    failure_reason: str | None
    chunk_count: int | None
    """Số đoạn của tệp đã dùng được, hoặc số đoạn tệp cần khi thất bại vì vượt trần."""
    index_version: str | None
    created_at: datetime

    @property
    def is_pending(self) -> bool:
        """Tệp đang chờ hoặc đang xử lý — việc còn nằm trong hàng đợi hay đang chạy."""
        return self.status in ("UPLOADED", "PROCESSING")

    def is_waiting_retry(self, now: datetime) -> bool:
        """Tệp lỗi tạm thời đang chờ tới giờ tự thử lại (có thể tới gần một ngày khi dịch vụ hết hạn mức ngày) — lúc
        này không bộ chạy nền nào giữ nó."""
        return self.status == "UPLOADED" and self.next_attempt_at is not None and self.next_attempt_at > now


@dataclass(frozen=True)
class RunRecord:
    """Một lần thử đánh chỉ mục một tệp."""

    file_id: int
    attempt_no: int
    started_at: datetime
    finished_at: datetime | None
    stopped_stage: str | None
    result: str
    reason: str | None


@dataclass(frozen=True)
class ChunkRecord:
    """Một đoạn của tệp."""

    seq: int
    section_path: str | None
    page_from: int | None
    content: str
    flagged: bool


@dataclass(frozen=True)
class NewDocument:
    """Dữ liệu ghi khi tải một tài liệu mới lên."""

    doc_name: str
    description: str | None
    scope_type: str
    scope_dept_id: int | None
    scope_role_id: int | None
    uploaded_by: int


@dataclass(frozen=True)
class NewFile:
    """Tệp vừa lưu vào kho tệp, chờ đánh chỉ mục."""

    file_name: str
    file_url: str
    file_type: str
    file_size: int
    page_count: int | None
    content_hash: str


DOCUMENT_COLUMNS = """
    d.id, d.doc_name, d.description, d.scope_type, d.scope_dept_id, d.scope_role_id, d.status, d.active_file_id,
    d.chunk_count, d.indexed_at, d.uploaded_by, d.created_at
"""

FILE_COLUMNS = """
    id, document_id, generation, file_name, file_url, file_type, file_size, page_count, status, current_stage,
    attempt_count, next_attempt_at, failure_reason, chunk_count, index_version, created_at
"""

SORT_EXPRESSIONS = {
    "docName": "lower(unaccent(d.doc_name))",
    "status": "CASE d.status WHEN 'UPLOADED' THEN 0 WHEN 'PROCESSING' THEN 1 WHEN 'INDEXED' THEN 2 ELSE 3 END",
    "chunkCount": "d.chunk_count",
    "createdAt": "d.created_at",
}
"""Biểu thức SQL của từng trường sắp xếp được phép — trạng thái xếp theo thứ tự chờ → đang xử lý → dùng được → lỗi."""

LIST_FROM = """
    FROM knowledge_documents d
    LEFT JOIN knowledge_files af ON af.id = d.active_file_id
    LEFT JOIN knowledge_files pf ON pf.pending_document_id = d.id
"""
"""Tài liệu nối tệp đang dùng (`af`) và tệp đang chờ (`pf`, tối đa một)."""

LIST_WHERE = """
    WHERE (cardinality(%(statuses)s::text[]) = 0 OR d.status = ANY(%(statuses)s::text[]))
      AND (cardinality(%(scope_types)s::text[]) = 0 OR d.scope_type = ANY(%(scope_types)s::text[]))
      AND (cardinality(%(file_types)s::text[]) = 0
           OR COALESCE(af.file_type, pf.file_type) = ANY(%(file_types)s::text[]))
      AND (cardinality(%(stages)s::text[]) = 0
           OR (d.status IN ('UPLOADED', 'PROCESSING') AND pf.current_stage = ANY(%(stages)s::text[])))
      AND (NOT %(flagged_only)s
           OR EXISTS (SELECT 1 FROM knowledge_chunks c WHERE c.file_id = d.active_file_id AND c.flagged))
      AND (%(q)s::text IS NULL
           OR lower(unaccent(d.doc_name)) LIKE lower(unaccent(%(q)s::text))
           OR lower(unaccent(COALESCE(d.description, ''))) LIKE lower(unaccent(%(q)s::text)))
"""


def knowledge_bytes(connection: TenantConnection) -> int:
    """Tổng dung lượng mọi tệp tri thức đang lưu (gồm tệp đang chờ thay), byte."""
    return fetch_int(connection, "SELECT COALESCE(SUM(file_size), 0) FROM knowledge_files")


def used_chunks(connection: TenantConnection) -> int:
    """Tổng số đoạn của các tài liệu đang dùng được — đem so với trần số đoạn của gói."""
    return active_chunk_total(connection)


def insert_document(connection: TenantConnection, document: NewDocument, file: NewFile) -> int:
    """Ghi tài liệu mới cùng tệp thế hệ 1 ở trạng thái chờ xử lý — dòng tệp đó chính là việc trong hàng đợi.

    Returns:
        khoá tài liệu vừa tạo.
    """
    document_sql = """
        INSERT INTO knowledge_documents (doc_name, description, scope_type, scope_dept_id, scope_role_id, uploaded_by)
        VALUES (%s, %s, %s, %s, %s, %s)
        RETURNING id
    """
    document_values = (
        document.doc_name,
        document.description,
        document.scope_type,
        document.scope_dept_id,
        document.scope_role_id,
        document.uploaded_by,
    )
    document_id = fetch_int(connection, document_sql, document_values)
    insert_file(connection, document_id, 1, file, document.uploaded_by)
    return document_id


def insert_file(connection: TenantConnection, document_id: int, generation: int, file: NewFile, user_id: int) -> None:
    """Ghi một tệp mới của tài liệu ở trạng thái chờ xử lý."""
    sql_text = """
        INSERT INTO knowledge_files
          (document_id, generation, file_name, file_url, file_type, file_size, page_count, content_hash, uploaded_by)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    """
    values = (
        document_id,
        generation,
        file.file_name,
        file.file_url,
        file.file_type,
        file.file_size,
        file.page_count,
        file.content_hash,
        user_id,
    )
    connection.execute(sql_text, values)


def find_documents(connection: TenantConnection, document_ids: Collection[int]) -> list[DocumentRecord]:
    """Các tài liệu theo khoá, xếp theo khoá."""
    sql_text = f"SELECT {DOCUMENT_COLUMNS} FROM knowledge_documents d WHERE d.id = ANY(%s) ORDER BY d.id"  # noqa: S608
    with connection.cursor(row_factory=class_row(DocumentRecord)) as cursor:
        return cursor.execute(sql_text, (list(document_ids),)).fetchall()


def get_document(connection: TenantConnection, document_id: int) -> DocumentRecord:
    """Một tài liệu theo khoá.

    Raises:
        AppError: 404 "Không tìm thấy nội dung bạn yêu cầu" khi tài liệu không có trong kho.
    """
    documents = find_documents(connection, [document_id])
    if not documents:
        raise not_found()
    return documents[0]


def lock_document(connection: TenantConnection, document_id: int) -> DocumentRecord | None:
    """Đọc một tài liệu và khoá dòng tới hết giao dịch — hai thao tác đổi cùng tài liệu chạy lần lượt."""
    sql_text = f"SELECT {DOCUMENT_COLUMNS} FROM knowledge_documents d WHERE d.id = %s FOR UPDATE"  # noqa: S608
    with connection.cursor(row_factory=class_row(DocumentRecord)) as cursor:
        return cursor.execute(sql_text, (document_id,)).fetchone()


def find_files(connection: TenantConnection, document_ids: Collection[int]) -> list[FileRecord]:
    """Mọi tệp của các tài liệu, thế hệ tăng dần."""
    sql_text = f"""
        SELECT {FILE_COLUMNS} FROM knowledge_files WHERE document_id = ANY(%s) ORDER BY document_id, generation
    """  # noqa: S608
    with connection.cursor(row_factory=class_row(FileRecord)) as cursor:
        return cursor.execute(sql_text, (list(document_ids),)).fetchall()


def lock_files(connection: TenantConnection, document_id: int) -> list[FileRecord]:
    """Mọi tệp của một tài liệu, khoá dòng tới hết giao dịch. Bộ chạy nền nhận việc bằng `SKIP LOCKED` nên không nhận
    được tệp đang bị khoá; nếu nó vừa nhận xong thì lệnh này chờ và đọc lại trạng thái mới."""
    sql_text = f"""
        SELECT {FILE_COLUMNS} FROM knowledge_files WHERE document_id = %s ORDER BY generation FOR UPDATE
    """  # noqa: S608
    with connection.cursor(row_factory=class_row(FileRecord)) as cursor:
        return cursor.execute(sql_text, (document_id,)).fetchall()


def flagged_chunk_counts(connection: TenantConnection, file_ids: Collection[int]) -> dict[int, int]:
    """Số đoạn bị gắn cờ của từng tệp; tệp không có đoạn nào bị gắn cờ thì không có trong kết quả."""
    if not file_ids:
        return {}
    sql_text = "SELECT file_id, COUNT(*) FROM knowledge_chunks WHERE flagged AND file_id = ANY(%s) GROUP BY file_id"
    with connection.cursor(row_factory=class_row(_FlaggedCount)) as cursor:
        rows = cursor.execute(sql_text, (list(file_ids),)).fetchall()
    return {row.file_id: row.count for row in rows}


def list_document_ids(
    connection: TenantConnection, filters: DocumentFilters, page: PageRequest
) -> tuple[list[int], int]:
    """Khoá tài liệu của một trang bảng kho tri thức theo bộ lọc và thứ tự, kèm tổng số tài liệu khớp bộ lọc."""
    params = _filter_params(filters)
    total = fetch_int(connection, f"SELECT COUNT(*) {LIST_FROM} {LIST_WHERE}", params)
    order_parts: list[sql.Composable] = [
        sql.SQL("{} {} NULLS LAST").format(sql.SQL(SORT_EXPRESSIONS[order.field]), sql.SQL(order.direction.upper()))
        for order in page.sort
    ]
    order_parts.append(sql.SQL("d.id DESC"))
    query = sql.SQL("SELECT d.id {} {} ORDER BY {} LIMIT %(limit)s OFFSET %(offset)s").format(
        sql.SQL(LIST_FROM), sql.SQL(LIST_WHERE), sql.SQL(", ").join(order_parts)
    )
    with connection.cursor(row_factory=scalar_row) as cursor:
        rows = cursor.execute(query, {**params, "limit": page.size, "offset": page.offset}).fetchall()
    return [int(row) for row in rows], total


def status_counts(connection: TenantConnection) -> dict[str, int]:
    """Số tài liệu theo trạng thái, cả kho."""
    sql_text = "SELECT status, COUNT(*) AS count FROM knowledge_documents GROUP BY status"
    with connection.cursor(row_factory=class_row(_StatusCount)) as cursor:
        rows = cursor.execute(sql_text).fetchall()
    return {row.status: row.count for row in rows}


def find_runs(connection: TenantConnection, document_id: int) -> list[RunRecord]:
    """Lịch sử các lần thử của mọi tệp còn lưu của tài liệu, mới nhất trước."""
    sql_text = """
        SELECT r.file_id, r.attempt_no, r.started_at, r.finished_at, r.stopped_stage, r.result, r.reason
        FROM knowledge_index_runs r JOIN knowledge_files f ON f.id = r.file_id
        WHERE f.document_id = %s
        ORDER BY r.started_at DESC, r.id DESC
    """
    with connection.cursor(row_factory=class_row(RunRecord)) as cursor:
        return cursor.execute(sql_text, (document_id,)).fetchall()


def find_chunks(
    connection: TenantConnection, file_id: int, q: str | None, flagged_only: bool, page: PageRequest
) -> tuple[list[ChunkRecord], int]:
    """Một trang đoạn của tệp theo số thứ tự, lọc theo từ khoá (không phân biệt dấu) và cờ; kèm tổng số đoạn khớp."""
    where = """
        WHERE file_id = %(file_id)s AND (NOT %(flagged_only)s OR flagged)
          AND (%(q)s::text IS NULL OR lower(unaccent(content)) LIKE lower(unaccent(%(q)s::text))
               OR lower(unaccent(COALESCE(section_path, ''))) LIKE lower(unaccent(%(q)s::text)))
    """
    params: dict[str, object] = {"file_id": file_id, "flagged_only": flagged_only, "q": like_pattern(q)}
    total = fetch_int(connection, f"SELECT COUNT(*) FROM knowledge_chunks {where}", params)  # noqa: S608
    page_sql = f"""
        SELECT seq, section_path, page_from, content, flagged FROM knowledge_chunks {where}
        ORDER BY seq LIMIT %(limit)s OFFSET %(offset)s
    """  # noqa: S608
    with connection.cursor(row_factory=class_row(ChunkRecord)) as cursor:
        rows = cursor.execute(page_sql, {**params, "limit": page.size, "offset": page.offset}).fetchall()
    return rows, total


def update_info(connection: TenantConnection, document_id: int, doc_name: str, description: str | None) -> None:
    """Ghi tên và mô tả mới của tài liệu."""
    sql_text = "UPDATE knowledge_documents SET doc_name = %s, description = %s WHERE id = %s"
    connection.execute(sql_text, (doc_name, description, document_id))


def update_scope(
    connection: TenantConnection, document_id: int, scope_type: str, dept_id: int | None, role_id: int | None
) -> None:
    """Ghi phạm vi đọc mới — truy xuất đọc thẳng cột này nên có hiệu lực ở câu hỏi kế tiếp."""
    sql_text = "UPDATE knowledge_documents SET scope_type = %s, scope_dept_id = %s, scope_role_id = %s WHERE id = %s"
    connection.execute(sql_text, (scope_type, dept_id, role_id, document_id))


def delete_files(connection: TenantConnection, file_ids: Collection[int]) -> None:
    """Xoá các dòng tệp; đoạn và lịch sử của chúng xoá theo."""
    connection.execute("DELETE FROM knowledge_files WHERE id = ANY(%s)", (list(file_ids),))


def requeue_failed_file(connection: TenantConnection, file_id: int) -> None:
    """Đưa tệp lỗi về hàng đợi như mới tải lên: số lần thử và số lần bị cắt ngang về 0, bỏ lý do lỗi và mốc thử lại."""
    sql_text = """
        UPDATE knowledge_files
        SET status = 'UPLOADED', attempt_count = 0, interrupt_count = 0, current_stage = NULL, next_attempt_at = NULL,
            claimed_at = NULL, failure_reason = NULL, error_detail = NULL, chunk_count = NULL, updated_at = now()
        WHERE id = %s AND status = 'FAILED'
    """
    connection.execute(sql_text, (file_id,))


def mark_waiting_if_inactive(connection: TenantConnection, document_id: int) -> None:
    """Tài liệu chưa có tệp dùng được thì về chờ xử lý; tài liệu đang dùng được giữ nguyên trạng thái."""
    set_document_status_if_inactive(connection, document_id, "UPLOADED")


def delete_document(connection: TenantConnection, document_id: int) -> None:
    """Xoá tài liệu; mọi tệp, đoạn, lịch sử xử lý xoá theo trong cùng giao dịch."""
    connection.execute("DELETE FROM knowledge_documents WHERE id = %s", (document_id,))


def like_pattern(q: str | None) -> str | None:
    """Mẫu `LIKE` tìm một từ khoá ở bất kỳ đâu, đã thoát ký tự đặc biệt. Bỏ dấu và viết thường làm ở CSDL cho cả hai
    vế (`lower(unaccent(…))`) — bỏ dấu trước vì `lower` của CSDL không chắc đổi được chữ hoa có dấu.

    Từ khoá rỗng hoặc chỉ có khoảng trắng là không lọc (`None`).
    """
    if q is None or not q.strip():
        return None
    return contains_pattern(q.strip())


def _filter_params(filters: DocumentFilters) -> dict[str, object]:
    return {
        "statuses": filters.statuses,
        "stages": filters.stages,
        "scope_types": filters.scope_types,
        "file_types": filters.file_types,
        "flagged_only": filters.flagged_only,
        "q": like_pattern(filters.q),
    }


@dataclass(frozen=True)
class _FlaggedCount:
    file_id: int
    count: int


@dataclass(frozen=True)
class _StatusCount:
    status: str
    count: int
