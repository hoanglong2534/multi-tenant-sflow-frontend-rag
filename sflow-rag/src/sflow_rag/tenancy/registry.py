"""Thông số chạy của doanh nghiệp lấy từ platform-service, đệm 5 phút; kiểm doanh nghiệp còn được phục vụ không
và gói có bật trợ lý không.

platform-service xoá khoá đệm `rag:runtime:<mã>` khi đổi trạng thái hay gói, nên đổi có hiệu lực ngay.
"""

from datetime import date
from http import HTTPStatus

from sflow_rag.clients.http import CallContext, UpstreamResponseError
from sflow_rag.clients.platform_client import PlatformClient
from sflow_rag.clients.schemas import TenantRuntime, TenantStatus
from sflow_rag.common.cache import Cache
from sflow_rag.common.errors import forbidden, unauthorized
from sflow_rag.common.messages import MODULE_NAMES, Language, localized

RUNTIME_TTL_SECONDS = 300
"""Thời hạn đệm thông số chạy của doanh nghiệp."""

ASSISTANT_MODULE = "ai"
"""Mã mô-đun trợ lý ảo trong danh sách mô-đun của gói."""


def runtime_cache_key(tenant_code: str) -> str:
    """Khoá đệm thông số chạy — platform-service xoá đúng khoá này (kèm tiền tố `rag:`)."""
    return f"runtime:{tenant_code}"


class TenantRegistry:
    """Đọc thông số chạy của doanh nghiệp, ưu tiên bản đệm."""

    def __init__(self, platform_client: PlatformClient, cache: Cache) -> None:
        self._platform_client = platform_client
        self._cache = cache

    def get(self, tenant_code: str, context: CallContext) -> TenantRuntime:
        """Thông số chạy. Doanh nghiệp không tồn tại ở platform-service → 401 (mã thông báo không còn hợp lệ)."""
        key = runtime_cache_key(tenant_code)
        cached = self._cache.get(key)
        if cached is not None:
            return TenantRuntime.model_validate_json(cached)
        try:
            runtime = self._platform_client.get_runtime(tenant_code, context)
        except UpstreamResponseError as error:
            if error.status_code == HTTPStatus.NOT_FOUND:
                raise unauthorized() from error
            raise
        self._cache.set(key, runtime.model_dump_json(by_alias=True), RUNTIME_TTL_SECONDS)
        return runtime


def check_serving(runtime: TenantRuntime, today: date) -> None:
    """Doanh nghiệp phải đang hoạt động và trong thời hạn hợp đồng; không thì 403 với câu báo đúng loại."""
    name_and_date: dict[str, object] = {"ten": runtime.tenant_name}
    if runtime.status == TenantStatus.SUSPENDED:
        raise forbidden("MSG-13", name_and_date)
    if runtime.status == TenantStatus.TERMINATED:
        raise forbidden("MSG-15", name_and_date)
    expired = runtime.status == TenantStatus.EXPIRED or today > runtime.expire_date
    if expired:
        raise forbidden("MSG-14", {**name_and_date, "ngay": runtime.expire_date.strftime("%d/%m/%Y")})
    if runtime.status != TenantStatus.ACTIVE:
        raise forbidden()
    if today < runtime.effective_date:
        raise forbidden("MSG-18", {**name_and_date, "ngay": runtime.effective_date.strftime("%d/%m/%Y")})


def require_assistant_module(runtime: TenantRuntime, language: Language) -> None:
    """Gói không bật trợ lý → 403 "gói không bao gồm mô-đun Trợ lý ảo" cho mọi điểm cuối của rag-service."""
    if not runtime.package.ai_enabled:
        raise forbidden("MSG-31", {"mo_dun": localized(MODULE_NAMES, ASSISTANT_MODULE, language)})
