"""Điểm cuối kho tri thức dưới `/api/t/knowledge`. Chỉ nhận tham số, kiểm quyền và gọi tầng nghiệp vụ.

Hiện có: tải một tài liệu lên (người có quyền quản lý tài liệu tri thức).
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.common.envelope import ok
from sflow_rag.deps import CallContextDep, ContextDep, TenantDep, require_permission
from sflow_rag.ingestion.limits import MAX_FILE_BYTES
from sflow_rag.knowledge import service

router = APIRouter(prefix="/api/t/knowledge", tags=["Kho tri thức"])

MANAGE = "KNOWLEDGE_MANAGE"
"""Quyền quản lý tài liệu tri thức."""

META_DESCRIPTION = (
    'Chuỗi JSON, ví dụ `{"docName": "Quy chế nghỉ phép 2026", "description": null, "scopeType": "DEPARTMENT", '
    '"scopeDeptId": 3, "scopeRoleId": null}`. `docName` 3–255 ký tự; `scopeType` ∈ `ALL` · `DEPARTMENT` · `ROLE` '
    "(mặc định `ALL`); `scopeDeptId` bắt buộc khi `DEPARTMENT`, `scopeRoleId` bắt buộc khi `ROLE`, ô còn lại để trống."
)
"""Mô tả phần `meta` hiện ở trang Swagger."""

ManagerDep = Annotated[AccessProfile, Depends(require_permission(MANAGE))]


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
    meta: Annotated[str, Form(description=META_DESCRIPTION)],
    profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
) -> dict[str, Any]:
    """Đọc tối đa 20 MB + 1 byte của tệp — đủ để biết tệp vượt cỡ mà không nạp cả tệp lớn vào bộ nhớ."""
    content = file.file.read(MAX_FILE_BYTES + 1)
    size_bytes = file.size if file.size is not None else len(content)
    upload = service.UploadedFile(file_name=file.filename or "", content=content, size_bytes=size_bytes)
    row = service.upload_document(context, tenant, profile, call, upload, meta)
    return ok(row.model_dump(mode="json"))
