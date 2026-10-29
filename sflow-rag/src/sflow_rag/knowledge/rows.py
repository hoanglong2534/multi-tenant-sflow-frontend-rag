"""Dựng dòng tài liệu và chi tiết tài liệu trả cho giao diện từ bản ghi trong CSDL và tên lấy từ org-service.

Mỗi tài liệu có tối đa hai tệp đáng kể: tệp **đang phục vụ** (đã dùng được) và tệp **đang chờ** (chưa xong, hoặc lỗi).
Chưa có tệp dùng được thì tệp đang chờ quyết định tiến trình và lỗi của cả dòng; đã có thì tệp đang chờ là bản thay.
"""

import logging
from collections.abc import Callable, Sequence
from dataclasses import dataclass

from sflow_rag.clients.schemas import Directory, TenantPackage
from sflow_rag.common.messages import Language, Message, localized
from sflow_rag.ingestion.model import FailureReason, FileType, IndexStage, ProcessingStatus
from sflow_rag.knowledge.repository import DocumentRecord, FileRecord, RunRecord
from sflow_rag.knowledge.schemas import (
    KnowledgeDetail,
    KnowledgeFailure,
    KnowledgeProgress,
    KnowledgeReplacement,
    KnowledgeRow,
    KnowledgeRun,
    KnowledgeScope,
    NamedRef,
    RunResult,
    ScopeType,
)

logger = logging.getLogger(__name__)

DELETED_NAMES: dict[str, Message] = {
    "department": Message("Đơn vị đã xoá", "Deleted unit"),
    "role": Message("Vai trò đã xoá", "Deleted role"),
    "user": Message("Người dùng đã xoá", "Deleted user"),
}
"""Tên hiện thay khi đơn vị, vai trò hay người dùng không còn trong org-service."""

SIZE_TEXTS: dict[str, Message] = {
    "pages": Message("{n} trang", "{n} pages"),
    "rows": Message("hơn 10.000 dòng", "more than 10,000 rows"),
}
"""Cỡ tệp điền vào câu báo tệp quá số trang / số dòng. Số dòng bảng tính không lưu lại nên chỉ nói vượt trần."""


@dataclass(frozen=True)
class RowContext:
    """Những gì cần ngoài bản ghi tài liệu để dựng một trang dòng tài liệu."""

    directory: Directory
    """Tên đơn vị, vai trò, người tải lên của cả trang."""
    language: Language
    package: TenantPackage
    """Gói đang dùng — tên gói, trần số đoạn điền vào câu báo vượt trần."""
    used_chunks: int
    """Tổng số đoạn đang dùng của kho."""
    flagged_counts: dict[int, int]
    """Số đoạn bị gắn cờ theo khoá tệp."""


def directory_ids(documents: Sequence[DocumentRecord]) -> tuple[set[int], set[int], set[int]]:
    """Id đơn vị, vai trò, người tải lên cần tra tên cho một trang tài liệu — để gọi org-service đúng một lần."""
    department_ids = {item.scope_dept_id for item in documents if item.scope_dept_id is not None}
    role_ids = {item.scope_role_id for item in documents if item.scope_role_id is not None}
    user_ids = {item.uploaded_by for item in documents}
    return department_ids, role_ids, user_ids


def build_rows(
    documents: Sequence[DocumentRecord], files: Sequence[FileRecord], context: RowContext
) -> list[KnowledgeRow]:
    """Dòng tài liệu theo thứ tự `documents`. Tài liệu không có tệp nào (không lẽ xảy ra) bị bỏ qua kèm nhật ký."""
    files_by_document = _group_files(files)
    rows: list[KnowledgeRow] = []
    for document in documents:
        own_files = files_by_document.get(document.id, [])
        if not own_files:
            logger.warning("Tài liệu tri thức %s không có tệp nào", document.id)
            continue
        rows.append(_build_row(document, own_files, context))
    return rows


def build_detail(
    document: DocumentRecord,
    files: Sequence[FileRecord],
    runs: Sequence[RunRecord],
    context: RowContext,
    current_index_version: str,
) -> KnowledgeDetail:
    """Chi tiết một tài liệu: dòng tài liệu cộng số trang, phiên bản chỉ mục, lịch sử các lần thử mới nhất trước."""
    own_files = list(files)
    row = _build_row(document, own_files, context)
    active = _active_file(document, own_files)
    shown = active or _waiting_file(own_files) or own_files[-1]
    return KnowledgeDetail(
        **row.model_dump(),
        page_count=shown.page_count,
        index_version=active.index_version if active is not None else None,
        current_index_version=current_index_version,
        runs=_runs(document, own_files, runs),
    )


def _group_files(files: Sequence[FileRecord]) -> dict[int, list[FileRecord]]:
    files_by_document: dict[int, list[FileRecord]] = {}
    for file in files:
        files_by_document.setdefault(file.document_id, []).append(file)
    return files_by_document


def _active_file(document: DocumentRecord, files: Sequence[FileRecord]) -> FileRecord | None:
    return next((file for file in files if file.id == document.active_file_id), None)


def _waiting_file(files: Sequence[FileRecord]) -> FileRecord | None:
    return next((file for file in files if file.status != ProcessingStatus.INDEXED), None)


def _build_row(document: DocumentRecord, files: list[FileRecord], context: RowContext) -> KnowledgeRow:
    active = _active_file(document, files)
    waiting = _waiting_file(files)
    shown = active or waiting or files[-1]
    progress_source = waiting if active is None and waiting is not None else shown
    replacement = None
    if active is not None and waiting is not None:
        replacement = _replacement(waiting, document, context)
    return KnowledgeRow(
        id=document.id,
        doc_name=document.doc_name,
        description=document.description,
        file_name=shown.file_name,
        file_type=FileType(shown.file_type),
        file_size=shown.file_size,
        scope=_scope(document, context.directory, context.language),
        status=ProcessingStatus(document.status),
        progress=_progress(progress_source),
        chunk_count=document.chunk_count,
        flagged_chunk_count=context.flagged_counts.get(active.id, 0) if active is not None else 0,
        failure=None if active is not None else _failure(progress_source, document, context),
        uploaded_by=_named(document.uploaded_by, context.directory.user_name, "user", context.language),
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


def _failure(file: FileRecord, document: DocumentRecord, context: RowContext) -> KnowledgeFailure | None:
    """Lỗi của tệp kèm tham số câu báo của giao diện — tên chỗ điền đúng như kho câu báo của giao diện (camelCase)."""
    if file.status != ProcessingStatus.FAILED or file.failure_reason is None:
        return None
    reason = FailureReason(file.failure_reason)
    params: dict[str, str | int] = {"tenTep": file.file_name, "tenTaiLieu": document.doc_name}
    if reason is FailureReason.CHUNK_LIMIT:
        params.update(
            hienTai=context.used_chunks,
            tran=context.package.max_knowledge_chunks or 0,
            tenGoi=context.package.package_name,
            soDoan=file.chunk_count or 0,
        )
    if reason is FailureReason.TOO_LARGE:
        params["soTrangHoacSoDong"] = _size_text(file, context.language)
    return KnowledgeFailure(reason=reason, params=params)


def _size_text(file: FileRecord, language: Language) -> str:
    if file.page_count is not None:
        return localized(SIZE_TEXTS, "pages", language).format(n=file.page_count)
    return localized(SIZE_TEXTS, "rows", language)


def _replacement(file: FileRecord, document: DocumentRecord, context: RowContext) -> KnowledgeReplacement:
    return KnowledgeReplacement(
        file_name=file.file_name,
        file_type=FileType(file.file_type),
        file_size=file.file_size,
        status=ProcessingStatus(file.status),
        progress=_progress(file),
        failure=_failure(file, document, context),
        created_at=file.created_at,
    )


def _runs(document: DocumentRecord, files: list[FileRecord], runs: Sequence[RunRecord]) -> list[KnowledgeRun]:
    """Lịch sử các lần thử, mới nhất trước; tệp đang hẹn giờ thử lại có thêm một dòng "chờ" ở đầu."""
    has_active = document.active_file_id is not None
    result = [_run(run, for_replacement=has_active and run.file_id != document.active_file_id) for run in runs]
    waiting = _waiting_file(files)
    if waiting is not None and waiting.status == ProcessingStatus.UPLOADED and waiting.next_attempt_at is not None:
        next_run = KnowledgeRun(
            attempt=waiting.attempt_count + 1,
            for_replacement=has_active,
            started_at=waiting.next_attempt_at,
            ended_at=None,
            stopped_stage=None,
            result=RunResult.WAITING,
            reason=None,
        )
        result.insert(0, next_run)
    return result


def _run(run: RunRecord, for_replacement: bool) -> KnowledgeRun:
    # Lần thử bị huỷ không có trên giao diện — hiện như lỗi hẳn
    result = RunResult.FAILED if run.result == "CANCELLED" else RunResult(run.result)
    stopped = IndexStage(run.stopped_stage) if run.stopped_stage is not None else None
    return KnowledgeRun(
        attempt=run.attempt_no,
        for_replacement=for_replacement,
        started_at=run.started_at,
        ended_at=run.finished_at,
        stopped_stage=stopped,
        result=result,
        reason=run.reason,
    )
