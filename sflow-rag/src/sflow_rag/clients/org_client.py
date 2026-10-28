"""Gọi org-service: hồ sơ quyền của người hỏi. Chuyển tiếp mã thông báo của người hỏi — org-service tự kiểm."""

from sflow_rag.clients.http import CallContext, ServiceClient
from sflow_rag.clients.schemas import AccessProfile

SERVICE_NAME = "org-service"
"""Tên service ghi trong nhật ký và lỗi khi gọi không được."""


class OrgClient:
    """Các điểm cuối nội bộ của org-service mà rag-service dùng."""

    def __init__(self, client: ServiceClient) -> None:
        self._client = client

    def get_access_profile(self, context: CallContext) -> AccessProfile:
        """Hồ sơ quyền của người trong mã thông báo. Mã hỏng hay người không tồn tại → `UpstreamResponseError`."""
        return self._client.get_data("/internal/users/me/access-profile", AccessProfile, context)
