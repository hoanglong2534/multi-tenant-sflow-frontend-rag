"""Mức dùng của doanh nghiệp đọc từ platform-service: tháng hiện tại đệm 30 giây trên Redis (`rag:usage:<mã>`), tháng
khác đọc thẳng.

Bảng kho tri thức hỏi lại vài giây một lần khi còn tài liệu đang xử lý — không đệm thì mỗi lần hỏi lại gọi
platform-service một lượt. Giữ chỗ hay hoàn lượt hỏi thì xoá đệm ngay để số lượt đã dùng luôn mới.
"""

from sflow_rag.clients.platform_client import PlatformClient
from sflow_rag.clients.schemas import TenantUsage
from sflow_rag.common.cache import Cache

USAGE_TTL_SECONDS = 30
"""Thời hạn đệm mức dùng tháng hiện tại."""


def usage_cache_key(tenant_code: str) -> str:
    """Khoá đệm mức dùng tháng hiện tại của một doanh nghiệp."""
    return f"usage:{tenant_code}"


class UsageReader:
    """Đọc mức dùng, ưu tiên bản đệm cho tháng hiện tại."""

    def __init__(self, platform: PlatformClient, cache: Cache) -> None:
        self._platform = platform
        self._cache = cache

    def current(self, tenant_code: str) -> TenantUsage:
        """Mức dùng tháng hiện tại (giờ Việt Nam)."""
        key = usage_cache_key(tenant_code)
        cached = self._cache.get(key)
        if cached is not None:
            return TenantUsage.model_validate_json(cached)
        usage = self._platform.get_usage(tenant_code)
        self._cache.set(key, usage.model_dump_json(by_alias=True), USAGE_TTL_SECONDS)
        return usage

    def of_month(self, tenant_code: str, month: str) -> TenantUsage:
        """Mức dùng một tháng `yyyy-MM` bất kỳ — không đệm."""
        return self._platform.get_usage(tenant_code, month)

    def forget(self, tenant_code: str) -> None:
        """Xoá bản đệm — gọi sau khi giữ chỗ hay hoàn một lượt hỏi."""
        self._cache.delete(usage_cache_key(tenant_code))
