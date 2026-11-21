"""Điểm cuối khoá mô hình ngôn ngữ và mức dùng trợ lý dưới `/api/t/ai` — cần quyền quản lý tài liệu tri thức. Chỉ
nhận tham số, kiểm quyền và gọi tầng nghiệp vụ."""

from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, Query

from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.common.envelope import ok
from sflow_rag.deps import ClientIpDep, ContextDep, TenantDep, require_permission
from sflow_rag.knowledge import ai_key, ai_usage
from sflow_rag.knowledge.ai_schemas import AiKeyInput, AiKeyTestInput

router = APIRouter(prefix="/api/t/ai", tags=["Khoá mô hình và mức dùng"])

MANAGE = "KNOWLEDGE_MANAGE"
"""Quyền quản lý tài liệu tri thức."""

ManagerDep = Annotated[AccessProfile, Depends(require_permission(MANAGE))]


@router.get(
    "/config",
    summary="Khoá mô hình đang dùng — chỉ dạng che",
    description="`mode` = `PLATFORM_KEY` hoặc `TENANT_KEY`; khoá riêng chỉ hiện 4 ký tự đầu và 4 ký tự cuối.",
)
def get_config(_profile: ManagerDep, tenant: TenantDep, context: ContextDep) -> dict[str, Any]:
    """Trạng thái khoá."""
    return ok(ai_key.get_config(context, tenant).model_dump(mode="json"))


@router.put(
    "/config",
    summary="Lưu khoá riêng của doanh nghiệp",
    description=(
        'Thân `{"apiKey": "…"}` 20–340 ký tự, không khoảng trắng. Mã hoá AES-256-GCM rồi lưu ở org-service; ghi nhật '
        "ký hoạt động không kèm giá trị khoá. Từ câu hỏi kế tiếp lượt gọi không trừ hạn mức gói; tài liệu đánh chỉ mục "
        "sau đó cũng nhúng bằng khoá riêng. Lỗi: 400 MSG-58."
    ),
)
def save_key(
    body: Annotated[AiKeyInput, Body()],
    profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    client_ip: ClientIpDep,
) -> dict[str, Any]:
    """Cấu hình sau khi lưu, dạng che."""
    return ok(ai_key.save_key(context, tenant, profile, body.api_key, client_ip).model_dump(mode="json"))


@router.delete(
    "/config",
    summary="Gỡ khoá riêng — quay về khoá của nền tảng",
    description="Trả cấu hình sau khi gỡ (`mode = PLATFORM_KEY`). Lượt gọi lại trừ vào hạn mức gói.",
)
def remove_key(profile: ManagerDep, tenant: TenantDep, context: ContextDep, client_ip: ClientIpDep) -> dict[str, Any]:
    """Cấu hình sau khi gỡ."""
    return ok(ai_key.remove_key(context, tenant, profile, client_ip).model_dump(mode="json"))


@router.post(
    "/config/test",
    summary="Thử khoá bằng một yêu cầu ngắn",
    description=(
        'Thân `{"apiKey": "…"}` để thử khoá vừa nhập (không lưu), hoặc `{}` để thử khoá đang lưu. Trả `valid` và '
        "`latencyMs` — không trả thông điệp lỗi của dịch vụ. Khoá đang lưu bị từ chối thì ghi nhật ký hoạt động. "
        "Lỗi: 400 MSG-58 khoá sai dạng hoặc chưa lưu khoá nào · 503 MSG-57 dịch vụ tạm không trả lời."
    ),
)
def test_key(
    body: Annotated[AiKeyTestInput, Body()],
    profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    client_ip: ClientIpDep,
) -> dict[str, Any]:
    """Kết quả thử khoá."""
    return ok(ai_key.test_key(context, tenant, profile, body.api_key, client_ip).model_dump(mode="json"))


@router.get(
    "/usage",
    summary="Mức dùng trợ lý và hạn mức tri thức của một tháng",
    description=(
        "`month` dạng `yyyy-MM`, mặc định tháng hiện tại (giờ Việt Nam). Lượt hỏi đã tính hạn mức lấy từ bộ đếm của "
        "nền tảng; token và lượt hỏi từng ngày đếm từ nhật ký mức dùng mô hình. Lỗi: 400 MSG-58 tháng sai dạng hoặc ở "
        "tương lai."
    ),
)
def get_usage(
    _profile: ManagerDep,
    tenant: TenantDep,
    context: ContextDep,
    month: Annotated[str | None, Query(max_length=7, description="Tháng `yyyy-MM`")] = None,
) -> dict[str, Any]:
    """Số liệu một tháng."""
    return ok(ai_usage.build_usage(context, tenant, month).model_dump(mode="json"))
