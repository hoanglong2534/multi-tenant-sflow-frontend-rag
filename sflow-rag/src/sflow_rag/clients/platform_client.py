"""Gọi platform-service: thông số chạy của doanh nghiệp (trạng thái, CSDL riêng, gói). Mã doanh nghiệp đặt trên
đường dẫn nên việc nền không có người dùng cũng gọi được."""

from sflow_rag.clients.http import CallContext, ServiceClient
from sflow_rag.clients.schemas import TenantRuntime

SERVICE_NAME = "platform-service"
"""Tên service ghi trong nhật ký và lỗi khi gọi không được."""


class PlatformClient:
    """Các điểm cuối nội bộ của platform-service mà rag-service dùng."""

    def __init__(self, client: ServiceClient) -> None:
        self._client = client

    def get_runtime(self, tenant_code: str, context: CallContext) -> TenantRuntime:
        """Thông số chạy của một doanh nghiệp. Mã không tồn tại → `UpstreamResponseError` 404."""
        return self._client.get_data(f"/internal/tenants/{tenant_code}/runtime", TenantRuntime, context)
