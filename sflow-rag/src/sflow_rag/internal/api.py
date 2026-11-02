"""Điểm cuối nội bộ dưới `/internal` cho service Java — không đi qua cổng vào của cụm. Bên gọi chuyển tiếp mã thông báo
của người đang thao tác (doanh nghiệp lấy từ đó) và gửi kèm mã xác thực nội bộ; thiếu hay sai mã → 403."""

from typing import Annotated, Any

from fastapi import APIRouter, Path

from sflow_rag.common.envelope import ok
from sflow_rag.deps import ContextDep, InternalTenantDep, LanguageDep
from sflow_rag.internal import service

router = APIRouter(prefix="/internal", tags=["Nội bộ"])

UserId = Annotated[int, Path(ge=1, description="Khoá người dùng")]


@router.get(
    "/personal-data/{user_id}",
    summary="Xuất dữ liệu cá nhân của một người — phiên và tin nhắn hỏi đáp",
    description="org-service gọi khi xuất dữ liệu cá nhân. `title` từng phần theo `Accept-Language`.",
)
def export_personal_data(
    user_id: UserId, tenant: InternalTenantDep, context: ContextDep, language: LanguageDep
) -> dict[str, Any]:
    """Bản xuất dữ liệu cá nhân."""
    return ok(service.export_personal_data(context, tenant, user_id, language).model_dump(mode="json"))


@router.post(
    "/personal-data/{user_id}/anonymize",
    summary="Ẩn danh — xoá mọi phiên hỏi đáp của một người",
    description="org-service gọi khi ẩn danh một người. Gọi lại lần hai trả `0`, `0`.",
)
def anonymize(user_id: UserId, tenant: InternalTenantDep, context: ContextDep) -> dict[str, Any]:
    """Số phiên, tin nhắn đã xoá."""
    return ok(service.anonymize(context, tenant, user_id).model_dump(mode="json"))


@router.get(
    "/storage/knowledge-files",
    summary="Tổng dung lượng tài liệu tri thức của doanh nghiệp",
    description="ticket-service gọi trước khi nhận tệp đính kèm — hạn mức dung lượng tính chung hai loại tệp.",
)
def knowledge_storage(tenant: InternalTenantDep, context: ContextDep) -> dict[str, Any]:
    """Dung lượng, byte."""
    return ok(service.knowledge_storage(context, tenant).model_dump(mode="json"))
