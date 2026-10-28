"""Dựng dòng tài liệu trả cho giao diện từ bản ghi trong CSDL và tên lấy từ org-service.

Mỗi tài liệu có tối đa hai tệp đáng kể: tệp **đang phục vụ** (đã dùng được) và tệp **đang chờ** (chưa xong, hoặc lỗi).
Chưa có tệp dùng được thì tệp đang chờ quyết định tiến trình và lỗi của cả dòng; đã có thì tệp đang chờ là bản thay.
"""

import logging
from collections.abc import Callable, Sequence

from sflow_rag.clients.schemas import Directory
from sflow_rag.common.messages import Language, Message, localized
from sflow_rag.ingestion.model import FailureReason, FileType, IndexStage, ProcessingStatus
from sflow_rag.knowledge.repository import DocumentRecord, FileRecord
from sflow_rag.knowledge.schemas import (
    KnowledgeFailure,
    KnowledgeProgress,
    KnowledgeReplacement,
    KnowledgeRow,
    KnowledgeScope,
    NamedRef,
    ScopeType,
)

logger = logging.getLogger(__name__)

DELETED_NAMES: dict[str, Message] = {
    "department": Message("Đơn vị đã xoá", "Deleted unit"),
    "role": Message("Vai trò đã xoá", "Deleted role"),
    "user": Message("Người dùng đã xoá", "Deleted user"),
}
"""Tên hiện thay khi đơn vị, vai trò hay người dùng không còn trong org-service."""


def directory_ids(documents: Sequence[DocumentRecord]) -> tuple[set[int], set[int], set[int]]:
    """Id đơn vị, vai trò, người tải lên cần tra tên cho một trang tài liệu — để gọi org-service đúng một lần."""
    department_ids = {item.scope_dept_id for item in documents if item.scope_dept_id is not None}
    role_ids = {item.scope_role_id for item in documents if item.scope_role_id is not None}
    user_ids = {item.uploaded_by for item in documents}
    return department_ids, role_ids, user_ids


def build_rows(
    documents: Sequence[DocumentRecord],
    files: Sequence[FileRecord],
    flagged_counts: dict[int, int],
    directory: Directory,
    language: Language,
) -> list[KnowledgeRow]:
    """Dòng tài liệu theo thứ tự `documents`. Tài liệu không có tệp nào (không lẽ xảy ra) bị bỏ qua kèm nhật ký."""
    files_by_document: dict[int, list[FileRecord]] = {}
    for file in files:
        files_by_document.setdefault(file.document_id, []).append(file)
    rows: list[KnowledgeRow] = []
    for document in documents:
        own_files = files_by_document.get(document.id, [])
        if not own_files:
            logger.warning("Tài liệu tri thức %s không có tệp nào", document.id)
            continue
        rows.append(_build_row(document, own_files, flagged_counts, directory, language))
    return rows


def _build_row(
    document: DocumentRecord,
    files: list[FileRecord],
    flagged_counts: dict[int, int],
    directory: Directory,
    language: Language,
) -> KnowledgeRow:
    active = next((file for file in files if file.id == document.active_file_id), None)
    waiting = next((file for file in files if file.status != ProcessingStatus.INDEXED), None)
    shown = active or waiting or files[-1]
    progress_source = waiting if active is None and waiting is not None else shown
    replacement = _replacement(waiting, document) if active is not None and waiting is not None else None
    return KnowledgeRow(
        id=document.id,
        doc_name=document.doc_name,
        description=document.description,
        file_name=shown.file_name,
        file_type=FileType(shown.file_type),
        file_size=shown.file_size,
        scope=_scope(document, directory, language),
        status=ProcessingStatus(document.status),
        progress=_progress(progress_source),
        chunk_count=document.chunk_count,
        flagged_chunk_count=flagged_counts.get(active.id, 0) if active is not None else 0,
        failure=None if active is not None else _failure(progress_source, document),
        uploaded_by=_named(document.uploaded_by, directory.user_name, "user", language),
        created_at=document.created_at,
        indexed_at=document.indexed_at,
        replacement=replacement,
    )


def _scope(document: DocumentRecord, directory: Directory, language: Language) -> KnowledgeScope:
    department = None
    role = None
    if document.scope_dept_id is not None:
        department = _named(document.scope_dept_id, directory.department_name, "department", language)
    if document.scope_role_id is not None:
        role = _named(document.scope_role_id, directory.role_name, "role", language)
    return KnowledgeScope(scope_type=ScopeType(document.scope_type), department=department, role=role)


def _named(item_id: int, lookup: Callable[[int], str | None], kind: str, language: Language) -> NamedRef:
    """Khoá kèm tên tra được; không còn thì tên thay "… đã xoá"."""
    name = lookup(item_id)
    if name is None:
        name = localized(DELETED_NAMES, kind, language)
    return NamedRef(id=item_id, name=name)


def _progress(file: FileRecord) -> KnowledgeProgress:
    """Tiến trình của một tệp; tệp đã dùng được thì không còn giai đoạn hay mốc thử lại."""
    if file.status == ProcessingStatus.INDEXED:
        return KnowledgeProgress(stage=None, attempt=file.attempt_count, next_retry_at=None)
    stage = IndexStage(file.current_stage) if file.current_stage is not None else None
    return KnowledgeProgress(stage=stage, attempt=file.attempt_count, next_retry_at=file.next_attempt_at)


def _failure(file: FileRecord, document: DocumentRecord) -> KnowledgeFailure | None:
    """Lỗi của tệp, kèm tên tệp và tên tài liệu để giao diện điền câu báo."""
    if file.status != ProcessingStatus.FAILED or file.failure_reason is None:
        return None
    params: dict[str, str | int] = {"ten_tep": file.file_name, "ten_tai_lieu": document.doc_name}
    return KnowledgeFailure(reason=FailureReason(file.failure_reason), params=params)


def _replacement(file: FileRecord, document: DocumentRecord) -> KnowledgeReplacement:
    return KnowledgeReplacement(
        file_name=file.file_name,
        file_type=FileType(file.file_type),
        file_size=file.file_size,
        status=ProcessingStatus(file.status),
        progress=_progress(file),
        failure=_failure(file, document),
        created_at=file.created_at,
    )
