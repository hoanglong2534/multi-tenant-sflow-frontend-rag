"""Nghiệp vụ đọc kho tri thức: bảng tài liệu kèm số liệu đầu trang, chi tiết một tài liệu, các đoạn của tệp đang dùng,
tệp gốc để tải về.

Người quản lý kho thấy mọi tài liệu; tệp gốc thì người chỉ được hỏi trợ lý cũng tải được, nhưng chỉ tài liệu nằm
trong phạm vi đọc của mình (để mở nguồn trích dẫn).
"""

import logging
from dataclasses import dataclass
from pathlib import Path

from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.errors import forbidden, not_found
from sflow_rag.common.paging import PageMeta, PageRequest, page_meta
from sflow_rag.context import AppContext
from sflow_rag.ingestion.model import FileType
from sflow_rag.knowledge import repository, views
from sflow_rag.knowledge.repository import FileRecord
from sflow_rag.knowledge.schemas import (
    DocumentFilters,
    KnowledgeChunk,
    KnowledgeDetail,
    KnowledgeRow,
    KnowledgeSummary,
)
from sflow_rag.security.reader_scope import reader_scope
from sflow_rag.tenancy.pools import TenantConnection

logger = logging.getLogger(__name__)

BYTES_PER_MB = 1024 * 1024
"""Số byte của 1 MB."""

MB_PER_GB = 1024
"""Số MB của 1 GB."""

MB_DIGITS = 1
"""Số chữ số thập phân của dung lượng đã dùng, MB."""

MEDIA_TYPES = {
    FileType.PDF: "application/pdf",
    FileType.DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    FileType.TXT: "text/plain; charset=utf-8",
    FileType.XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
"""Kiểu nội dung trả kèm tệp gốc theo loại tệp."""


@dataclass(frozen=True)
class DocumentPage:
    """Một trang bảng kho tri thức."""

    rows: list[KnowledgeRow]
    meta: PageMeta
    summary: KnowledgeSummary


@dataclass(frozen=True)
class OriginalFile:
    """Tệp gốc sẵn để gửi về trình duyệt."""

    path: Path
    file_name: str
    """Tên tệp lúc tải lên — tên gợi ý khi lưu."""
    media_type: str


def list_documents(
    context: AppContext, tenant: TenantRuntime, call: CallContext, filters: DocumentFilters, page: PageRequest
) -> DocumentPage:
    """Một trang tài liệu theo bộ lọc, kèm số liệu đầu trang của cả kho (không theo bộ lọc)."""
    with context.pools.connection(tenant) as connection:
        document_ids, total = repository.list_document_ids(connection, filters, page)
        rows = views.load_rows(context, call, tenant, connection, document_ids)
        summary = _summary(context, tenant, call, connection)
    return DocumentPage(rows=rows, meta=page_meta(page, total), summary=summary)


def get_detail(context: AppContext, tenant: TenantRuntime, call: CallContext, document_id: int) -> KnowledgeDetail:
    """Chi tiết một tài liệu kèm lịch sử các lần thử.

    Raises:
        AppError: 404 khi tài liệu không có trong kho.
    """
    with context.pools.connection(tenant) as connection:
        return views.load_detail(context, call, tenant, connection, document_id)


def list_chunks(
    context: AppContext, tenant: TenantRuntime, document_id: int, q: str | None, flagged_only: bool, page: PageRequest
) -> tuple[list[KnowledgeChunk], PageMeta]:
    """Một trang đoạn của tệp đang dùng; tài liệu chưa có tệp dùng được thì danh sách rỗng.

    Raises:
        AppError: 404 khi tài liệu không có trong kho.
    """
    with context.pools.connection(tenant) as connection:
        documents = repository.find_documents(connection, [document_id])
        if not documents:
            raise not_found()
        active_file_id = documents[0].active_file_id
        if active_file_id is None:
            return [], page_meta(page, 0)
        records, total = repository.find_chunks(connection, active_file_id, q, flagged_only, page)
    chunks = [
        KnowledgeChunk(
            seq=record.seq,
            position=record.section_path,
            page=record.page_from,
            content=record.content,
            flagged=record.flagged,
        )
        for record in records
    ]
    return chunks, page_meta(page, total)


def open_original(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, document_id: int, generation: int | None
) -> OriginalFile:
    """Tệp gốc để tải về. Người quản lý kho tải mọi tài liệu — chưa có tệp dùng được thì tải tệp đang chờ hay đã lỗi;
    người chỉ được hỏi trợ lý chỉ tải tệp đang dùng của tài liệu trong phạm vi đọc của mình.

    Raises:
        AppError: 404 khi tài liệu không có, chưa có tệp tải được, hoặc `generation` (thế hệ tệp ghi trong nguồn trích
            dẫn) khác thế hệ đang phục vụ; 403 khi tài liệu nằm ngoài phạm vi đọc.
    """
    scope = reader_scope(profile)
    with context.pools.connection(tenant) as connection:
        documents = repository.find_documents(connection, [document_id])
        if not documents:
            raise not_found()
        document = documents[0]
        if not scope.can_read(document.scope_type, document.scope_dept_id, document.scope_role_id):
            raise forbidden()
        file = _downloadable_file(connection, document.id, document.active_file_id, scope.sees_all)
    if file is None or (generation is not None and generation != file.generation):
        raise not_found()
    path = context.files.path_of(file.file_url)
    if not path.is_file():
        logger.error("Tệp gốc của tài liệu tri thức %s không còn trên đĩa: %s", document_id, file.file_url)
        raise not_found()
    return OriginalFile(path=path, file_name=file.file_name, media_type=MEDIA_TYPES[FileType(file.file_type)])


def _downloadable_file(
    connection: TenantConnection, document_id: int, active_file_id: int | None, sees_all: bool
) -> FileRecord | None:
    files = repository.find_files(connection, [document_id])
    active = next((file for file in files if file.id == active_file_id), None)
    if active is not None or not sees_all:
        return active
    pending = next((file for file in files if file.status != "INDEXED"), None)
    return pending or (files[-1] if files else None)


def _summary(
    context: AppContext, tenant: TenantRuntime, call: CallContext, connection: TenantConnection
) -> KnowledgeSummary:
    """Số liệu đầu trang: tài liệu theo trạng thái, số đoạn, lượt hỏi tháng này, khoá riêng, dung lượng."""
    counts = repository.status_counts(connection)
    package = tenant.package
    usage = context.platform.get_usage(tenant.tenant_code)
    key = context.org.get_llm_key(tenant.tenant_code)
    used_bytes = repository.knowledge_bytes(connection) + context.ticket.get_attachment_bytes(call)
    storage_limit_mb = package.storage_limit_gb * MB_PER_GB if package.storage_limit_gb is not None else None
    return KnowledgeSummary(
        total=sum(counts.values()),
        indexed=counts.get("INDEXED", 0),
        processing=counts.get("UPLOADED", 0) + counts.get("PROCESSING", 0),
        failed=counts.get("FAILED", 0),
        package_name=package.package_name,
        chunk_used=repository.used_chunks(connection),
        chunk_limit=package.max_knowledge_chunks,
        ai_call_used=usage.ai_call_count,
        ai_call_limit=package.max_ai_calls_per_month,
        uses_own_key=key.encrypted_key is not None,
        storage_used_mb=round(used_bytes / BYTES_PER_MB, MB_DIGITS),
        storage_limit_mb=storage_limit_mb,
    )
