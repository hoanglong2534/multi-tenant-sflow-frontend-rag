"""Điểm cuối kho tri thức dưới `/api/t/knowledge`. Chỉ nhận tham số, kiểm quyền và gọi tầng nghiệp vụ.

Mọi điểm cuối cần quyền quản lý tài liệu tri thức, trừ tải tệp gốc: người được hỏi trợ lý cũng tải được tài liệu
trong phạm vi đọc của mình (để mở nguồn trích dẫn).
"""

import unicodedata
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, Body, Depends, File, Form, Path, Query, UploadFile, status
from fastapi.responses import FileResponse

from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.common.envelope import ok
from sflow_rag.common.paging import DEFAULT_PAGE_SIZE, SortDirection, SortOrder, parse_page_request
from sflow_rag.deps import CallContextDep, ContextDep, TenantDep, require_permission
from sflow_rag.ingestion.limits import MAX_FILE_BYTES
from sflow_rag.ingestion.model import FileType, IndexStage, ProcessingStatus
from sflow_rag.knowledge import browse, manage, service
from sflow_rag.knowledge.schemas import DocumentFilters, DocumentInfoInput, ScopeInput, ScopeType

router = APIRouter(prefix="/api/t/knowledge", tags=["Kho tri thức"])

MANAGE = "KNOWLEDGE_MANAGE"
"""Quyền quản lý tài liệu tri thức."""

QUERY = "KNOWLEDGE_QUERY"
"""Quyền hỏi trợ lý ảo."""

META_MAX_BYTES = 16 * 1024
"""Cỡ tối đa đọc của phần `meta` khi trình duyệt gửi nó như một tệp JSON — dư cho tên, mô tả và phạm vi."""

CHUNK_PAGE_SIZE = 50
"""Số đoạn mỗi trang mặc định của danh sách đoạn."""

DOCUMENT_SORT_FIELDS = {"docName", "status", "chunkCount", "createdAt"}
"""Trường sắp xếp được phép của bảng kho tri thức."""

DEFAULT_DOCUMENT_SORT = [SortOrder("createdAt", SortDirection.DESC)]
"""Thứ tự mặc định: tài liệu tải lên gần nhất trước."""

META_DESCRIPTION = (
    'Chuỗi JSON, ví dụ `{"docName": "Quy chế nghỉ phép 2026", "description": null, "scopeType": "DEPARTMENT", '
    '"scopeDeptId": 3, "scopeRoleId": null}`. `docName` 3–255 ký tự; `scopeType` ∈ `ALL` · `DEPARTMENT` · `ROLE` '
    "(mặc định `ALL`); `scopeDeptId` bắt buộc khi `DEPARTMENT`, `scopeRoleId` bắt buộc khi `ROLE`, ô còn lại để trống."
)
"""Mô tả phần `meta` hiện ở trang Swagger."""

ManagerDep = Annotated[AccessProfile, Depends(require_permission(MANAGE))]
ReaderDep = Annotated[AccessProfile, Depends(require_permission(MANAGE, QUERY))]
DocumentId = Annotated[int, Path(description="Khoá tài liệu")]


def _read_upload(file: UploadFile) -> service.UploadedFile:
    """Đọc tối đa 20 MB + 1 byte của tệp — đủ để biết tệp vượt cỡ mà không nạp cả tệp lớn vào bộ nhớ."""
    content = file.file.read(MAX_FILE_BYTES + 1)
    size_bytes = file.size if file.size is not None else len(content)
    return service.UploadedFile(file_name=file.filename or "", content=content, size_bytes=size_bytes)


def _meta_text(meta: UploadFile | str) -> str:
    """Phần `meta` dạng chữ. Trình duyệt gửi `FormData` kèm `Blob` JSON thì phần đó đến như một tệp — đọc nội dung tệp;
    công cụ khác (Swagger, curl) gửi như một ô chữ thường."""
    if isinstance(meta, str):
        return meta
    return meta.file.read(META_MAX_BYTES).decode("utf-8", errors="replace")


def _ascii_file_name(file_name: str) -> str:
    """Tên tệp bỏ dấu, giữ hoa thường; bỏ mọi ký tự ngoài ASCII và dấu nháy, gạch chéo ngược."""
    decomposed = unicodedata.normalize("NFD", file_name.replace("đ", "d").replace("Đ", "D"))
    plain = "".join(char for char in decomposed if unicodedata.category(char) != "Mn")
    return plain.encode("ascii", "ignore").decode().replace('"', "").replace("\\", "")


def content_disposition(file_name: str) -> str:
    """Tiêu đề lưu tệp với tên gốc: bản chữ thuần không dấu cho trình duyệt cũ, bản UTF-8 cho trình duyệt mới."""
    ascii_name = _ascii_file_name(file_name)
    return f"attachment; filename=\"{ascii_name or 'tai-lieu'}\"; filename*=UTF-8''{quote(file_name, safe='')}"


@router.get(
    "/documents",
    summary="Bảng tài liệu kho tri thức kèm số liệu đầu trang",
    description=(
        "Lọc theo trạng thái, giai đoạn đang chạy, phạm vi, loại tệp (chọn nhiều — gửi lặp tham số), chỉ tài liệu có "
        "đoạn bị gắn cờ, từ khoá trong tên và mô tả (không phân biệt dấu). `meta.summary` là số liệu của cả kho, không "
        "theo bộ lọc. Sắp theo `docName`, `status`, `chunkCount`, `createdAt`."
    ),
)
def list_documents(
    _profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
    status_filter: Annotated[list[ProcessingStatus] | None, Query(alias="status")] = None,
    stage: Annotated[list[IndexStage] | None, Query()] = None,
    scope_type: Annotated[list[ScopeType] | None, Query(alias="scopeType")] = None,
    file_type: Annotated[list[FileType] | None, Query(alias="fileType")] = None,
    flagged_only: Annotated[bool, Query(alias="flaggedOnly")] = False,
    q: Annotated[str | None, Query(max_length=255)] = None,
    page: int = 0,
    size: int = DEFAULT_PAGE_SIZE,
    sort: Annotated[list[str] | None, Query()] = None,
) -> dict[str, Any]:
    """Một trang tài liệu."""
    page_request = parse_page_request(page, size, sort, DOCUMENT_SORT_FIELDS, DEFAULT_DOCUMENT_SORT)
    filters = DocumentFilters(
        statuses=[item.value for item in status_filter or []],
        stages=[item.value for item in stage or []],
        scope_types=[item.value for item in scope_type or []],
        file_types=[item.value for item in file_type or []],
        flagged_only=flagged_only,
        q=q,
    )
    result = browse.list_documents(context, tenant, call, filters, page_request)
    meta = {**result.meta.model_dump(mode="json"), "summary": result.summary.model_dump(mode="json")}
    return ok([row.model_dump(mode="json") for row in result.rows], meta)


@router.post(
    "/documents",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Tải một tài liệu lên và xếp vào hàng đợi đánh chỉ mục",
    description=(
        "Nhận PDF, DOCX, TXT, XLSX ≤ 20 MB (PDF ≤ 300 trang, bảng tính ≤ 10.000 dòng); loại tệp xác định theo "
        "nội dung. Trả 202 kèm dòng tài liệu ở trạng thái chờ xử lý. Lỗi: 400 MSG-58 thông tin đi kèm sai · "
        "400 MSG-84 tệp sai loại hay quá cỡ · 400 MSG-120 quá số trang / số dòng · 429 MSG-41 hết dung lượng · "
        "429 MSG-121 kho đã chạm trần số đoạn."
    ),
)
def upload_document(
    file: Annotated[UploadFile, File(description="Tệp tài liệu")],
    meta: Annotated[UploadFile | str, Form(description=META_DESCRIPTION)],
    profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
) -> dict[str, Any]:
    """Nhận tệp và phần thông tin đi kèm."""
    row = service.upload_document(context, tenant, profile, call, _read_upload(file), _meta_text(meta))
    return ok(row.model_dump(mode="json"))


@router.get(
    "/documents/{document_id}",
    summary="Chi tiết tài liệu — tiến trình, phiên bản chỉ mục, lịch sử các lần thử",
    description="Lỗi: 404 MSG-32 tài liệu không có trong kho.",
)
def get_document(
    document_id: DocumentId, _profile: ManagerDep, tenant: TenantDep, context: ContextDep, call: CallContextDep
) -> dict[str, Any]:
    """Chi tiết một tài liệu."""
    return ok(browse.get_detail(context, tenant, call, document_id).model_dump(mode="json"))


@router.put(
    "/documents/{document_id}",
    summary="Sửa tên, mô tả tài liệu",
    description="Lỗi: 400 MSG-58 tên ngoài 3–255 ký tự, mô tả quá 1.000 ký tự · 404 MSG-32.",
)
def update_document(
    document_id: DocumentId,
    info: Annotated[DocumentInfoInput, Body()],
    _profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
) -> dict[str, Any]:
    """Ghi tên và mô tả mới, trả chi tiết tài liệu."""
    return ok(manage.update_info(context, tenant, call, document_id, info).model_dump(mode="json"))


@router.put(
    "/documents/{document_id}/scope",
    summary="Đổi phạm vi đọc — có hiệu lực ở câu hỏi kế tiếp",
    description=(
        "Lỗi: 400 MSG-58 thiếu đơn vị hoặc vai trò, khai ô không dùng tới, đơn vị / vai trò không còn tồn tại · "
        "404 MSG-32."
    ),
)
def update_scope(
    document_id: DocumentId,
    scope: Annotated[ScopeInput, Body()],
    _profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
) -> dict[str, Any]:
    """Ghi phạm vi mới, trả chi tiết tài liệu."""
    return ok(manage.update_scope(context, tenant, call, document_id, scope).model_dump(mode="json"))


@router.put(
    "/documents/{document_id}/file",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Thay tệp — bản cũ vẫn phục vụ tới khi bản mới dùng được",
    description=(
        "Trả 202 kèm chi tiết tài liệu (bản mới ở `replacement`, hoặc thay thẳng khi chưa có bản dùng được). Lỗi: "
        "400 MSG-84, MSG-120 · 404 MSG-32 · 409 MSG-136 đang có tệp chờ hoặc đang xử lý · 429 MSG-41 hết dung lượng."
    ),
)
def replace_file(
    document_id: DocumentId,
    file: Annotated[UploadFile, File(description="Tệp mới")],
    profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
) -> dict[str, Any]:
    """Nhận tệp mới của tài liệu."""
    detail = manage.replace_file(context, tenant, profile, call, document_id, _read_upload(file))
    return ok(detail.model_dump(mode="json"))


@router.post(
    "/documents/{document_id}/reindex",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Xử lý lại tệp lỗi — đặt lại số lần thử",
    description=(
        "Trả 202 kèm chi tiết tài liệu. Lỗi: 404 MSG-32 · 409 MSG-136 tệp đang chờ hoặc đang xử lý · 409 MSG-34 "
        "không có tệp lỗi · 409 MSG-127 tệp lỗi là bản quét."
    ),
)
def reindex_document(
    document_id: DocumentId, _profile: ManagerDep, tenant: TenantDep, context: ContextDep, call: CallContextDep
) -> dict[str, Any]:
    """Đưa tệp lỗi về hàng đợi."""
    return ok(manage.reindex(context, tenant, call, document_id).model_dump(mode="json"))


@router.get(
    "/documents/{document_id}/file",
    summary="Tải tệp gốc — cả khi mở nguồn trích dẫn",
    description=(
        "Người quản lý kho tải mọi tài liệu; người chỉ được hỏi trợ lý chỉ tải tài liệu trong phạm vi đọc của mình. "
        "`generation` (tuỳ chọn) là thế hệ tệp ghi trong nguồn trích dẫn. Lỗi: 403 MSG-30 ngoài phạm vi · 404 MSG-32 "
        "không có, chưa dùng được hoặc thế hệ tệp đã đổi. Lỗi trả JSON."
    ),
    response_class=FileResponse,
)
def download_document(
    document_id: DocumentId,
    profile: ReaderDep,
    tenant: TenantDep,
    context: ContextDep,
    generation: Annotated[int | None, Query(ge=1)] = None,
) -> FileResponse:
    """Gửi tệp gốc về trình duyệt kèm tên lúc tải lên."""
    original = browse.open_original(context, tenant, profile, document_id, generation)
    headers = {"Content-Disposition": content_disposition(original.file_name), "X-Content-Type-Options": "nosniff"}
    return FileResponse(original.path, media_type=original.media_type, headers=headers)


@router.delete(
    "/documents/{document_id}",
    summary="Xoá tài liệu cùng mọi tệp và đoạn trong một giao dịch",
    description="Trả `data: null`. Lỗi: 404 MSG-32 · 409 MSG-136 đang có tệp chờ hoặc đang xử lý.",
)
def delete_document(
    document_id: DocumentId, _profile: ManagerDep, tenant: TenantDep, context: ContextDep, call: CallContextDep
) -> dict[str, Any]:
    """Xoá một tài liệu."""
    manage.delete_document(context, tenant, call, document_id)
    return ok(None)


@router.get(
    "/documents/{document_id}/chunks",
    summary="Các đoạn của tệp đang dùng",
    description=(
        "Theo số thứ tự đoạn, 50 đoạn mỗi trang; `q` tìm trong nội dung và vị trí (không phân biệt dấu), "
        "`flaggedOnly` chỉ đoạn bị gắn cờ. Tài liệu chưa có tệp dùng được → danh sách rỗng. Lỗi: 404 MSG-32."
    ),
)
def list_chunks(
    document_id: DocumentId,
    _profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    q: Annotated[str | None, Query(max_length=255)] = None,
    flagged_only: Annotated[bool, Query(alias="flaggedOnly")] = False,
    page: int = 0,
    size: int = CHUNK_PAGE_SIZE,
) -> dict[str, Any]:
    """Một trang đoạn."""
    page_request = parse_page_request(page, size, None, set(), [])
    chunks, meta = browse.list_chunks(context, tenant, document_id, q, flagged_only, page_request)
    return ok([chunk.model_dump(mode="json") for chunk in chunks], meta.model_dump(mode="json"))
