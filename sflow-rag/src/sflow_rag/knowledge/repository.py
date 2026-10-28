"""Câu SQL trên bảng tài liệu, tệp và đoạn tri thức trong CSDL của một doanh nghiệp. Chỉ đọc ghi bảng của rag-service;
dữ liệu khác (tên đơn vị, người dùng…) lấy qua API."""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime

from psycopg.rows import class_row, scalar_row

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
    file_type: str
    file_size: int
    status: str
    current_stage: str | None
    attempt_count: int
    next_attempt_at: datetime | None
    failure_reason: str | None
    created_at: datetime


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


def _single_int(connection: TenantConnection, sql: str, params: tuple[object, ...] = ()) -> int:
    """Chạy câu trả đúng một số nguyên (tổng, đếm, khoá vừa tạo)."""
    with connection.cursor(row_factory=scalar_row) as cursor:
        value = cursor.execute(sql, params).fetchone()
    if value is None:
        raise RuntimeError(f"Câu SQL không trả giá trị: {sql.split()[0]}")
    return int(value)


def knowledge_bytes(connection: TenantConnection) -> int:
    """Tổng dung lượng mọi tệp tri thức đang lưu (gồm tệp đang chờ thay), byte."""
    return _single_int(connection, "SELECT COALESCE(SUM(file_size), 0) FROM knowledge_files")


def used_chunks(connection: TenantConnection) -> int:
    """Tổng số đoạn của các tài liệu đang dùng được — đem so với trần số đoạn của gói."""
    sql = "SELECT COALESCE(SUM(chunk_count), 0) FROM knowledge_documents WHERE active_file_id IS NOT NULL"
    return _single_int(connection, sql)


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
    document_id = _single_int(connection, document_sql, document_values)
    file_sql = """
        INSERT INTO knowledge_files
          (document_id, generation, file_name, file_url, file_type, file_size, page_count, content_hash, uploaded_by)
        VALUES (%s, 1, %s, %s, %s, %s, %s, %s, %s)
    """
    file_values = (
        document_id,
        file.file_name,
        file.file_url,
        file.file_type,
        file.file_size,
        file.page_count,
        file.content_hash,
        document.uploaded_by,
    )
    connection.execute(file_sql, file_values)
    return document_id


def find_documents(connection: TenantConnection, document_ids: Collection[int]) -> list[DocumentRecord]:
    """Các tài liệu theo khoá, xếp theo khoá."""
    sql = """
        SELECT id, doc_name, description, scope_type, scope_dept_id, scope_role_id, status, active_file_id,
               chunk_count, indexed_at, uploaded_by, created_at
        FROM knowledge_documents WHERE id = ANY(%s) ORDER BY id
    """
    with connection.cursor(row_factory=class_row(DocumentRecord)) as cursor:
        return cursor.execute(sql, (list(document_ids),)).fetchall()


def find_files(connection: TenantConnection, document_ids: Collection[int]) -> list[FileRecord]:
    """Mọi tệp của các tài liệu, thế hệ tăng dần."""
    sql = """
        SELECT id, document_id, generation, file_name, file_type, file_size, status, current_stage, attempt_count,
               next_attempt_at, failure_reason, created_at
        FROM knowledge_files WHERE document_id = ANY(%s) ORDER BY document_id, generation
    """
    with connection.cursor(row_factory=class_row(FileRecord)) as cursor:
        return cursor.execute(sql, (list(document_ids),)).fetchall()


def flagged_chunk_counts(connection: TenantConnection, file_ids: Collection[int]) -> dict[int, int]:
    """Số đoạn bị gắn cờ của từng tệp; tệp không có đoạn nào bị gắn cờ thì không có trong kết quả."""
    if not file_ids:
        return {}
    sql = "SELECT file_id, COUNT(*) FROM knowledge_chunks WHERE flagged AND file_id = ANY(%s) GROUP BY file_id"
    with connection.cursor(row_factory=class_row(_FlaggedCount)) as cursor:
        rows = cursor.execute(sql, (list(file_ids),)).fetchall()
    return {row.file_id: row.count for row in rows}


@dataclass(frozen=True)
class _FlaggedCount:
    file_id: int
    count: int
