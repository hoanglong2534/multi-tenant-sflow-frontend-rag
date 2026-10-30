"""Gọi platform-service: thông số chạy của doanh nghiệp (trạng thái, CSDL riêng, gói). Mã doanh nghiệp đặt trên
đường dẫn nên việc nền không có người dùng cũng gọi được."""

from sflow_rag.clients.http import CallContext, QueryParams, ServiceClient
from sflow_rag.clients.schemas import (
    AiCallRelease,
    AiCallReservation,
    KnowledgeChunkUsage,
    TenantRef,
    TenantRuntime,
    TenantUsage,
)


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

    def set_knowledge_chunk_count(self, tenant_code: str, count: int) -> KnowledgeChunkUsage:
        """Ghi tổng số đoạn tri thức đang dùng của doanh nghiệp (giá trị tuyệt đối) — gọi sau khi tài liệu kích hoạt
        hoặc bị xoá. Lệnh ghi nên bộ gọi chung không tự thử lại."""
        path = f"/internal/tenants/{tenant_code}/usage/knowledge-chunks"
        return self._client.send_data("PUT", path, KnowledgeChunkUsage, CallContext(), body={"count": count})

    def reserve_ai_call(self, tenant_code: str) -> AiCallReservation:
        """Giữ chỗ một lượt hỏi trong hạn mức tháng của doanh nghiệp — tăng nguyên tử ở platform-service."""
        path = f"/internal/tenants/{tenant_code}/usage/ai-calls/reserve"
        return self._client.send_data("POST", path, AiCallReservation, CallContext(), body={})

    def release_ai_call(self, tenant_code: str, month: str) -> AiCallRelease:
        """Hoàn một lượt đã giữ chỗ vào đúng tháng đã giữ — gọi khi mô hình lỗi sau khi giữ chỗ."""
        path = f"/internal/tenants/{tenant_code}/usage/ai-calls/release"
        return self._client.send_data("POST", path, AiCallRelease, CallContext(), body={"month": month})

    def get_usage(self, tenant_code: str, month: str | None = None) -> TenantUsage:
        """Mức dùng của doanh nghiệp trong một tháng `yyyy-MM`; bỏ trống là tháng hiện tại theo giờ Việt Nam."""
        params: QueryParams = {"month": month} if month is not None else {}
        return self._client.get_data(
            f"/internal/tenants/{tenant_code}/usage", TenantUsage, CallContext(), params=params
        )
