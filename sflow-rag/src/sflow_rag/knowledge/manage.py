"""Nghiệp vụ sửa kho tri thức: đổi tên và mô tả, đổi phạm vi đọc, thay tệp, xử lý lại tệp lỗi, xoá tài liệu.

Mỗi thao tác khoá dòng tài liệu tới hết giao dịch, nên hai thao tác trên cùng một tài liệu chạy lần lượt. Tệp gốc
trên đĩa chỉ bị xoá **sau** khi giao dịch xác nhận — giao dịch lỗi thì tệp cũ vẫn còn nguyên.
"""

import logging
from datetime import datetime

from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.clock import now_utc
from sflow_rag.common.errors import AppError, bad_request, not_found
from sflow_rag.common.messages import Language, Message, local_time_message, localized
from sflow_rag.context import AppContext
from sflow_rag.indexing.store import lock_knowledge_quota
from sflow_rag.ingestion.file_check import check_knowledge_file
from sflow_rag.ingestion.model import FailureReason, ProcessingStatus
from sflow_rag.knowledge import repository, views
from sflow_rag.knowledge.quota import check_storage
from sflow_rag.knowledge.repository import DocumentRecord, FileRecord
from sflow_rag.knowledge.schemas import DocumentInfoInput, KnowledgeDetail, ScopeInput
from sflow_rag.knowledge.service import UploadedFile, clean_file_name, scope_directory, scope_problems, store_file
from sflow_rag.tenancy.pools import TenantConnection

logger = logging.getLogger(__name__)

OBJECT_NAME = Message("Tài liệu", "Document")
"""Tên loại đối tượng điền vào câu báo "… đang ở trạng thái … nên không thực hiện được"."""

STATUS_NAMES: dict[str, Message] = {
    ProcessingStatus.UPLOADED: Message("Chờ xử lý", "Waiting"),
    ProcessingStatus.PROCESSING: Message("Đang xử lý", "Processing"),
    ProcessingStatus.INDEXED: Message("Dùng được", "Ready"),
    ProcessingStatus.FAILED: Message("Lỗi", "Failed"),
}
"""Tên trạng thái tài liệu bằng ngôn ngữ nghiệp vụ — như nhãn trạng thái trên giao diện."""


def update_info(
    context: AppContext, tenant: TenantRuntime, call: CallContext, document_id: int, info: DocumentInfoInput
) -> KnowledgeDetail:
    """Ghi tên và mô tả mới; mô tả rỗng lưu thành không có.

    Raises:
        AppError: 404 khi tài liệu không có trong kho.
    """
    with context.pools.connection(tenant) as connection:
        _lock(connection, document_id)
        repository.update_info(connection, document_id, info.doc_name, info.description or None)
        connection.commit()
        return views.load_detail(context, call, tenant, connection, document_id)


def update_scope(
    context: AppContext, tenant: TenantRuntime, call: CallContext, document_id: int, scope: ScopeInput
) -> KnowledgeDetail:
    """Đổi phạm vi đọc — truy xuất đọc thẳng cột phạm vi nên có hiệu lực ngay ở câu hỏi kế tiếp.

    Raises:
        AppError: 400 khai phạm vi thiếu, thừa, hoặc đơn vị / vai trò không còn tồn tại; 404 khi tài liệu không có.
    """
    problems = scope_problems(scope)
    if problems:
        raise bad_request(problems)
    scope_directory(context, call, scope, [])
    with context.pools.connection(tenant) as connection:
        _lock(connection, document_id)
        repository.update_scope(
            connection, document_id, scope.scope_type.value, scope.scope_dept_id, scope.scope_role_id
        )
        connection.commit()
        return views.load_detail(context, call, tenant, connection, document_id)


def replace_file(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    call: CallContext,
    document_id: int,
    upload: UploadedFile,
) -> KnowledgeDetail:
    """Thay tệp của tài liệu. Tài liệu đang dùng được thì bản cũ vẫn phục vụ tới khi bản mới kích hoạt; chưa có bản
    dùng được thì thay thẳng. Bản thay trước đó đã lỗi bị bỏ.

    Raises:
        AppError: 400 tệp sai loại, quá cỡ, quá số trang / số dòng; 404 khi tài liệu không có; 409 khi đang có tệp
            chờ hoặc đang xử lý; 429 hết dung lượng của gói.
    """
    file_name = clean_file_name(upload.file_name)
    checked = check_knowledge_file(file_name, upload.content, upload.size_bytes)
    attachment_bytes = context.ticket.get_attachment_bytes(call)
    with context.pools.connection(tenant) as connection:
        document = _lock(connection, document_id)
        files = repository.find_files(connection, [document_id])
        _require_idle(document, files)
        lock_knowledge_quota(connection)
        discarded = [file for file in files if file.id != document.active_file_id]
        freed_bytes = sum(file.file_size for file in discarded)
        used_bytes = repository.knowledge_bytes(connection) - freed_bytes + attachment_bytes
        check_storage(tenant.package, used_bytes, checked.size_bytes)
        generation = max(file.generation for file in files) + 1
        new_file = store_file(context.files, tenant.tenant_code, file_name, upload, checked)
        try:
            repository.delete_files(connection, [file.id for file in discarded])
            repository.insert_file(connection, document_id, generation, new_file, profile.user_id)
            repository.mark_waiting_if_inactive(connection, document_id)
            connection.commit()
        except BaseException:
            context.files.delete(new_file.file_url)
            raise
        detail = views.load_detail(context, call, tenant, connection, document_id)
    for file in discarded:
        context.files.delete(file.file_url)
    context.wake_indexing(tenant.tenant_code)
    return detail


def reindex(context: AppContext, tenant: TenantRuntime, call: CallContext, document_id: int) -> KnowledgeDetail:
    """Xử lý lại tệp lỗi: về hàng đợi với số lần thử bằng 0. Tệp lỗi có thể là tệp đầu tiên hoặc bản thay.

    Raises:
        AppError: 404 khi tài liệu không có; 409 khi tệp đang chờ hoặc đang xử lý, khi không có tệp lỗi nào ("đang ở
            trạng thái …"), hoặc tệp là bản quét ("là bản quét ảnh… hãy tải bản có chữ").
    """
    language = Language(call.language)
    with context.pools.connection(tenant) as connection:
        document = _lock(connection, document_id)
        files = repository.find_files(connection, [document_id])
        _require_idle(document, files)
        failed = next((file for file in files if file.status == ProcessingStatus.FAILED), None)
        if failed is None:
            raise _status_conflict(document, language)
        if failed.failure_reason == FailureReason.SCANNED:
            # Chạy lại vẫn không đọc được chữ — báo đúng lý do và cách gỡ: tải bản có chữ
            raise AppError(409, "MSG-127", {"ten_tep": failed.file_name})
        repository.requeue_failed_file(connection, failed.id)
        repository.mark_waiting_if_inactive(connection, document_id)
        connection.commit()
        detail = views.load_detail(context, call, tenant, connection, document_id)
    context.wake_indexing(tenant.tenant_code)
    return detail


def delete_document(context: AppContext, tenant: TenantRuntime, call: CallContext, document_id: int) -> None:
    """Xoá tài liệu cùng mọi tệp, đoạn, lịch sử xử lý trong một giao dịch; sau đó xoá tệp gốc trên đĩa và báo lại tổng
    số đoạn cho platform-service. Câu hỏi sau đó không còn trích dẫn tài liệu này.

    Raises:
        AppError: 404 khi tài liệu không có; 409 khi có tệp đang xử lý hoặc sắp tới lượt. Tệp đang chờ giờ tự thử lại
            thì vẫn xoá được — không có gì đang ghi đoạn của nó, mà chờ thì có thể tới gần một ngày.
    """
    with context.pools.connection(tenant) as connection:
        document = _lock(connection, document_id)
        files = repository.lock_files(connection, document_id)
        now = now_utc()
        if any(file.is_pending and not file.is_waiting_retry(now) for file in files):
            raise _busy(document)
        repository.delete_document(connection, document_id)
        connection.commit()
        chunk_total = repository.used_chunks(connection)
    for file in files:
        context.files.delete(file.file_url)
    if document.active_file_id is not None:
        _report_chunk_total(context, tenant.tenant_code, chunk_total)


def _lock(connection: TenantConnection, document_id: int) -> DocumentRecord:
    document = repository.lock_document(connection, document_id)
    if document is None:
        raise not_found()
    return document


def _require_idle(document: DocumentRecord, files: list[FileRecord]) -> None:
    """Tài liệu có tệp đang chờ hoặc đang xử lý thì chưa thay tệp hay xử lý lại được — hai thao tác này tạo việc mới
    chồng lên việc còn trong hàng đợi.

    Mọi tệp còn dở đều chỉ đang chờ giờ tự thử lại thì báo kèm giờ đó: chờ vì dịch vụ hết hạn mức ngày có thể tới gần
    một ngày, câu "đang được xử lý" làm người quản trị tưởng tài liệu bị kẹt.
    """
    pending = [file for file in files if file.is_pending]
    if not pending:
        return
    now = now_utc()
    retry_times = [file.next_attempt_at for file in pending if file.is_waiting_retry(now) and file.next_attempt_at]
    if len(retry_times) == len(pending):
        raise _waiting_retry(document, min(retry_times))
    raise _busy(document)


def _busy(document: DocumentRecord) -> AppError:
    return AppError(409, "MSG-136", {"ten_tai_lieu": document.doc_name})


def _waiting_retry(document: DocumentRecord, retry_at: datetime) -> AppError:
    """409 "đang chờ Hệ thống tự xử lý lại lúc …" kèm giờ tự thử lại sớm nhất."""
    return AppError(409, "MSG-138", {"ten_tai_lieu": document.doc_name, "gio_thu_lai": local_time_message(retry_at)})


def _status_conflict(document: DocumentRecord, language: Language) -> AppError:
    params: dict[str, object] = {
        "doi_tuong": localized({"name": OBJECT_NAME}, "name", language),
        "ten": document.doc_name,
        "trang_thai": localized(STATUS_NAMES, document.status, language),
    }
    return AppError(409, "MSG-34", params)


def _report_chunk_total(context: AppContext, tenant_code: str, total: int) -> None:
    try:
        context.platform.set_knowledge_chunk_count(tenant_code, total)
    except Exception as error:
        # Con số chỉ phục vụ màn giám sát của nền tảng; trần số đoạn do rag-service tự kiểm trên bảng của mình
        logger.warning("Không báo được số đoạn tri thức của doanh nghiệp %s: %s", tenant_code, error)
