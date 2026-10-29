"""Đọc bản ghi tài liệu từ CSDL rồi dựng dòng tài liệu, chi tiết tài liệu cho phản hồi — dùng chung cho mọi điểm cuối
kho tri thức. Tên đơn vị, vai trò, người tải lên của cả trang lấy bằng **một** lần gọi org-service."""

from collections.abc import Sequence

from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import Directory, TenantRuntime
from sflow_rag.common.errors import not_found
from sflow_rag.common.messages import Language
from sflow_rag.context import AppContext
from sflow_rag.knowledge import repository
from sflow_rag.knowledge.repository import DocumentRecord
from sflow_rag.knowledge.rows import RowContext, build_detail, build_rows, directory_ids
from sflow_rag.knowledge.schemas import KnowledgeDetail, KnowledgeRow
from sflow_rag.tenancy.pools import TenantConnection


def load_rows(
    context: AppContext,
    call: CallContext,
    tenant: TenantRuntime,
    connection: TenantConnection,
    document_ids: Sequence[int],
    directory: Directory | None = None,
) -> list[KnowledgeRow]:
    """Dòng tài liệu theo đúng thứ tự `document_ids`. `directory` đã có sẵn (lúc tải lên) thì không gọi lại."""
    by_id = {item.id: item for item in repository.find_documents(connection, document_ids)}
    documents = [by_id[document_id] for document_id in document_ids if document_id in by_id]
    files = repository.find_files(connection, [item.id for item in documents])
    row_context = _row_context(context, call, tenant, connection, documents, directory)
    return build_rows(documents, files, row_context)


def load_detail(
    context: AppContext, call: CallContext, tenant: TenantRuntime, connection: TenantConnection, document_id: int
) -> KnowledgeDetail:
    """Chi tiết một tài liệu.

    Raises:
        AppError: 404 "Không tìm thấy nội dung bạn yêu cầu" khi tài liệu không có trong kho của doanh nghiệp.
    """
    documents = repository.find_documents(connection, [document_id])
    if not documents:
        raise not_found()
    document = documents[0]
    files = repository.find_files(connection, [document_id])
    if not files:
        raise not_found()
    runs = repository.find_runs(connection, document_id)
    row_context = _row_context(context, call, tenant, connection, documents, None)
    return build_detail(document, files, runs, row_context, context.current_index_version())


def _row_context(
    context: AppContext,
    call: CallContext,
    tenant: TenantRuntime,
    connection: TenantConnection,
    documents: Sequence[DocumentRecord],
    directory: Directory | None,
) -> RowContext:
    if directory is None:
        department_ids, role_ids, user_ids = directory_ids(documents)
        directory = context.org.get_directory(call, department_ids, role_ids, user_ids)
    active_ids = [item.active_file_id for item in documents if item.active_file_id is not None]
    return RowContext(
        directory=directory,
        language=Language(call.language),
        package=tenant.package,
        used_chunks=repository.used_chunks(connection),
        flagged_counts=repository.flagged_chunk_counts(connection, active_ids),
    )
