"""Gọi platform-service: thông số chạy của doanh nghiệp (trạng thái, CSDL riêng, gói). Mã doanh nghiệp đặt trên
đường dẫn nên việc nền không có người dùng cũng gọi được."""

from sflow_rag.clients.http import CallContext, QueryParams, ServiceClient
from sflow_rag.clients.schemas import TenantRef, TenantRuntime


class PlatformClient:
    """Các điểm cuối nội bộ của platform-service mà rag-service dùng."""

    def __init__(self, client: ServiceClient) -> None:
        self._client = client

    def get_runtime(self, tenant_code: str, context: CallContext) -> TenantRuntime:
        """Thông số chạy của một doanh nghiệp. Mã không tồn tại → `UpstreamResponseError` 404."""
        return self._client.get_data(f"/internal/tenants/{tenant_code}/runtime", TenantRuntime, context)

    def list_ai_tenants(self) -> list[str]:
        """Mã các doanh nghiệp đang hoạt động có gói bật trợ lý — để việc nền biết phải quét CSDL nào."""
        params: QueryParams = {"aiEnabled": "true"}
        tenants = self._client.get_list("/internal/tenants", TenantRef, CallContext(), params=params)
        return [tenant.tenant_code for tenant in tenants]
