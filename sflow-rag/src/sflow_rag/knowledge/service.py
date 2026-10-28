"""Nghiệp vụ tải một tài liệu tri thức lên: kiểm thông tin đi kèm, kiểm tệp, kiểm đơn vị / vai trò còn tồn tại, kiểm
hạn mức dung lượng và trần số đoạn, lưu tệp, ghi tài liệu cùng tệp chờ xử lý rồi đánh thức bộ chạy nền.

Mọi bước kiểm chạy trước khi chạm đĩa hay CSDL; ghi CSDL lỗi thì xoá tệp vừa lưu, không để tệp mồ côi.
"""

import hashlib
import json
from dataclasses import dataclass
from pathlib import PurePosixPath

from pydantic import ValidationError

from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, Directory, TenantRuntime
from sflow_rag.common.errors import FieldProblem, bad_request, field_problems
from sflow_rag.common.messages import Language
from sflow_rag.context import AppContext
from sflow_rag.ingestion.file_check import CheckedFile, check_knowledge_file
from sflow_rag.knowledge import repository
from sflow_rag.knowledge.quota import check_chunk_room, check_storage
from sflow_rag.knowledge.repository import NewDocument, NewFile
from sflow_rag.knowledge.rows import build_rows
from sflow_rag.knowledge.schemas import KnowledgeRow, ScopeType, UploadMeta
from sflow_rag.storage.file_store import FileStore
from sflow_rag.tenancy.pools import TenantConnection

MAX_FILE_NAME_CHARS = 255
"""Độ dài tối đa của tên tệp lưu cùng tài liệu — bằng độ dài cột."""


@dataclass(frozen=True)
class UploadedFile:
    """Tệp trình duyệt gửi lên."""

    file_name: str
    content: bytes
    """Nội dung — với tệp quá lớn chỉ là phần đầu, đủ để biết tệp vượt cỡ."""
    size_bytes: int
    """Cỡ thật của tệp, byte."""


def upload_document(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    call: CallContext,
    upload: UploadedFile,
    meta_text: str,
) -> KnowledgeRow:
    """Nhận một tài liệu, trả dòng tài liệu ở trạng thái chờ xử lý.

    Raises:
        AppError: 400 thông tin đi kèm sai ("Dữ liệu gửi lên chưa hợp lệ…" kèm từng ô), tệp sai loại hay quá cỡ,
            quá số trang / số dòng; 429 hết dung lượng của gói, kho đã chạm trần số đoạn.
    """
    meta = parse_meta(meta_text)
    file_name = clean_file_name(upload.file_name)
    checked = check_knowledge_file(file_name, upload.content, upload.size_bytes)
    directory = _directory_for(context, call, meta, profile.user_id)
    missing = missing_scope_targets(meta, directory)
    if missing:
        raise bad_request(missing)
    attachment_bytes = context.ticket.get_attachment_bytes(call)
    with context.pools.connection(tenant) as connection:
        check_storage(tenant.package, repository.knowledge_bytes(connection) + attachment_bytes, checked.size_bytes)
        check_chunk_room(tenant.package, repository.used_chunks(connection))
        document = _new_document(meta, profile.user_id)
        document_id = _save(context.files, connection, tenant.tenant_code, document, file_name, upload, checked)
        row = load_row(connection, document_id, directory, Language(call.language))
    context.wake_indexing(tenant.tenant_code)
    return row


def parse_meta(meta_text: str) -> UploadMeta:
    """Đọc phần `meta` (chuỗi JSON) và kiểm phạm vi khai đủ, không thừa.

    Raises:
        AppError: 400 kèm lỗi từng ô; JSON hỏng thì lỗi nằm ở ô `meta`.
    """
    try:
        raw = json.loads(meta_text)
    except json.JSONDecodeError as error:
        raise bad_request([FieldProblem(key="meta", message_key="json")]) from error
    if not isinstance(raw, dict):
        raise bad_request([FieldProblem(key="meta", message_key="json")])
    try:
        meta = UploadMeta.model_validate(raw)
    except ValidationError as error:
        raise bad_request(field_problems(error.errors())) from error
    problems = scope_problems(meta)
    if problems:
        raise bad_request(problems)
    return meta


def scope_problems(meta: UploadMeta) -> list[FieldProblem]:
    """Phạm vi theo đơn vị phải có đơn vị, theo vai trò phải có vai trò; ô không dùng tới phải bỏ trống."""
    return [
        *_target_problems("scopeDeptId", meta.scope_dept_id, needed=meta.scope_type is ScopeType.DEPARTMENT),
        *_target_problems("scopeRoleId", meta.scope_role_id, needed=meta.scope_type is ScopeType.ROLE),
    ]


def _target_problems(key: str, value: int | None, needed: bool) -> list[FieldProblem]:
    if needed and value is None:
        return [FieldProblem(key=key, message_key="required")]
    if not needed and value is not None:
        return [FieldProblem(key=key, message_key="not_allowed")]
    return []


def missing_scope_targets(meta: UploadMeta, directory: Directory) -> list[FieldProblem]:
    """Đơn vị hay vai trò được chọn mà org-service không còn biết (đã xoá) — giao diện phải chọn lại."""
    problems: list[FieldProblem] = []
    if meta.scope_dept_id is not None and directory.department_name(meta.scope_dept_id) is None:
        problems.append(FieldProblem(key="scopeDeptId", message_key="missing_ref"))
    if meta.scope_role_id is not None and directory.role_name(meta.scope_role_id) is None:
        problems.append(FieldProblem(key="scopeRoleId", message_key="missing_ref"))
    return problems


def clean_file_name(raw_name: str) -> str:
    """Chỉ giữ tên tệp, bỏ mọi phần thư mục trình duyệt hay công cụ gửi kèm; tên quá dài thì cắt phần trước đuôi."""
    name = PurePosixPath(raw_name.replace("\\", "/")).name.strip()
    if len(name) <= MAX_FILE_NAME_CHARS:
        return name
    suffix = PurePosixPath(name).suffix
    return name[: MAX_FILE_NAME_CHARS - len(suffix)] + suffix


def load_row(connection: TenantConnection, document_id: int, directory: Directory, language: Language) -> KnowledgeRow:
    """Dòng tài liệu của một tài liệu vừa ghi; tên đơn vị, vai trò, người tải lên lấy từ `directory` đã có."""
    documents = repository.find_documents(connection, [document_id])
    files = repository.find_files(connection, [document_id])
    active_ids = [item.active_file_id for item in documents if item.active_file_id is not None]
    flagged = repository.flagged_chunk_counts(connection, active_ids)
    return build_rows(documents, files, flagged, directory, language)[0]


def _directory_for(context: AppContext, call: CallContext, meta: UploadMeta, user_id: int) -> Directory:
    """Một lần gọi org-service lấy tên đơn vị / vai trò được chọn và tên người tải lên."""
    department_ids = [meta.scope_dept_id] if meta.scope_dept_id is not None else []
    role_ids = [meta.scope_role_id] if meta.scope_role_id is not None else []
    return context.org.get_directory(call, department_ids, role_ids, [user_id])


def _new_document(meta: UploadMeta, user_id: int) -> NewDocument:
    return NewDocument(
        doc_name=meta.doc_name,
        description=meta.description or None,
        scope_type=meta.scope_type.value,
        scope_dept_id=meta.scope_dept_id,
        scope_role_id=meta.scope_role_id,
        uploaded_by=user_id,
    )


def _save(
    files: FileStore,
    connection: TenantConnection,
    tenant_code: str,
    document: NewDocument,
    file_name: str,
    upload: UploadedFile,
    checked: CheckedFile,
) -> int:
    """Lưu tệp rồi ghi CSDL và xác nhận ngay — việc phải có trong hàng đợi trước khi đánh thức bộ chạy nền.

    Ghi CSDL lỗi thì xoá tệp vừa lưu.
    """
    file_url = files.save(tenant_code, upload.content, checked.file_type.extension)
    new_file = NewFile(
        file_name=file_name,
        file_url=file_url,
        file_type=checked.file_type.value,
        file_size=checked.size_bytes,
        page_count=checked.page_count,
        content_hash=hashlib.sha256(upload.content).hexdigest(),
    )
    try:
        document_id = repository.insert_document(connection, document, new_file)
        connection.commit()
    except BaseException:
        files.delete(file_url)
        raise
    return document_id
