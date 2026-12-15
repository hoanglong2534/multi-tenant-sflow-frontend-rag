"""Nghiệp vụ tải một tài liệu tri thức lên: kiểm thông tin đi kèm, kiểm tệp, kiểm đơn vị / vai trò còn tồn tại, kiểm
hạn mức dung lượng và trần số đoạn, lưu tệp, ghi tài liệu cùng tệp chờ xử lý rồi đánh thức bộ chạy nền.

Mọi bước kiểm chạy trước khi chạm đĩa hay CSDL; ghi CSDL lỗi thì xoá tệp vừa lưu, không để tệp mồ côi. Các hàm kiểm
phạm vi, làm sạch tên tệp, lưu tệp dùng chung với thao tác đổi phạm vi và thay tệp.
"""

import hashlib
import json
from dataclasses import dataclass
from pathlib import PurePosixPath

from pydantic import ValidationError

from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, Directory, TenantRuntime
from sflow_rag.common.errors import FieldProblem, bad_request, field_problems
from sflow_rag.context import AppContext
from sflow_rag.indexing.store import lock_knowledge_quota
from sflow_rag.ingestion.file_check import CheckedFile, check_knowledge_file
from sflow_rag.knowledge import repository, views
from sflow_rag.knowledge.quota import check_chunk_room, check_storage
from sflow_rag.knowledge.repository import NewDocument, NewFile
from sflow_rag.knowledge.schemas import KnowledgeRow, ScopeInput, ScopeType, UploadMeta
from sflow_rag.storage.file_store import FileStore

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
    directory = scope_directory(context, call, meta, [profile.user_id])
    attachment_bytes = context.ticket.get_attachment_bytes(call)
    with context.pools.connection(tenant) as connection:
        # Giữ khoá kho tới khi ghi xong — hai lần tải lên cùng lúc không cùng lọt qua hạn mức
        lock_knowledge_quota(connection)
        check_storage(tenant.package, repository.knowledge_bytes(connection) + attachment_bytes, checked.size_bytes)
        check_chunk_room(tenant.package, repository.used_chunks(connection))
        new_file = store_file(context.files, tenant.tenant_code, file_name, upload, checked)
        try:
            document_id = repository.insert_document(connection, _new_document(meta, profile.user_id), new_file)
            connection.commit()
        except BaseException:
            context.files.delete(new_file.file_url)
            raise
        row = views.load_rows(context, call, tenant, connection, [document_id], directory)[0]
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


def scope_problems(scope: ScopeInput) -> list[FieldProblem]:
    """Phạm vi theo đơn vị phải có đơn vị, theo vai trò phải có vai trò; ô không dùng tới phải bỏ trống."""
    return [
        *_target_problems("scopeDeptId", scope.scope_dept_id, needed=scope.scope_type is ScopeType.DEPARTMENT),
        *_target_problems("scopeRoleId", scope.scope_role_id, needed=scope.scope_type is ScopeType.ROLE),
    ]


def _target_problems(key: str, value: int | None, needed: bool) -> list[FieldProblem]:
    if needed and value is None:
        return [FieldProblem(key=key, message_key="required")]
    if not needed and value is not None:
        return [FieldProblem(key=key, message_key="not_allowed")]
    return []


def missing_scope_targets(scope: ScopeInput, directory: Directory) -> list[FieldProblem]:
    """Đơn vị hay vai trò được chọn mà org-service không còn biết (đã xoá) — giao diện phải chọn lại."""
    problems: list[FieldProblem] = []
    if scope.scope_dept_id is not None and directory.department_name(scope.scope_dept_id) is None:
        problems.append(FieldProblem(key="scopeDeptId", message_key="missing_ref"))
    if scope.scope_role_id is not None and directory.role_name(scope.scope_role_id) is None:
        problems.append(FieldProblem(key="scopeRoleId", message_key="missing_ref"))
    return problems


def scope_directory(context: AppContext, call: CallContext, scope: ScopeInput, user_ids: list[int]) -> Directory:
    """Một lần gọi org-service lấy tên đơn vị / vai trò được chọn và tên các người dùng cần hiện.

    Raises:
        AppError: 400 khi đơn vị hay vai trò được chọn không còn tồn tại.
    """
    department_ids = [scope.scope_dept_id] if scope.scope_dept_id is not None else []
    role_ids = [scope.scope_role_id] if scope.scope_role_id is not None else []
    directory = context.org.get_directory(call, department_ids, role_ids, user_ids)
    missing = missing_scope_targets(scope, directory)
    if missing:
        raise bad_request(missing)
    return directory


def clean_file_name(raw_name: str) -> str:
    """Chỉ giữ tên tệp, bỏ mọi phần thư mục trình duyệt hay công cụ gửi kèm; tên quá dài thì cắt phần trước đuôi."""
    name = PurePosixPath(raw_name.replace("\\", "/")).name.strip()
    if len(name) <= MAX_FILE_NAME_CHARS:
        return name
    suffix = PurePosixPath(name).suffix
    return name[: MAX_FILE_NAME_CHARS - len(suffix)] + suffix


def store_file(
    files: FileStore, tenant_code: str, file_name: str, upload: UploadedFile, checked: CheckedFile
) -> NewFile:
    """Lưu tệp đã kiểm vào thư mục của doanh nghiệp; trả thông tin tệp để ghi CSDL. Nơi gọi xoá tệp nếu ghi lỗi."""
    file_url = files.save(tenant_code, upload.content, checked.file_type.extension)
    return NewFile(
        file_name=file_name,
        file_url=file_url,
        file_type=checked.file_type.value,
        file_size=checked.size_bytes,
        page_count=checked.page_count,
        content_hash=hashlib.sha256(upload.content).hexdigest(),
    )


def _new_document(meta: UploadMeta, user_id: int) -> NewDocument:
    return NewDocument(
        doc_name=meta.doc_name,
        description=meta.description or None,
        scope_type=meta.scope_type.value,
        scope_dept_id=meta.scope_dept_id,
        scope_role_id=meta.scope_role_id,
        uploaded_by=user_id,
    )
