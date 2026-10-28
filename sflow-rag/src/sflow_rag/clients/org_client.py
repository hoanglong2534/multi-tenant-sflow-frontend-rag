"""Gọi org-service: hồ sơ quyền của người hỏi, tên đơn vị / vai trò / người dùng theo id. Chuyển tiếp mã thông báo
của người hỏi — org-service tự kiểm."""

from collections.abc import Collection

from sflow_rag.clients.http import CallContext, QueryParams, ServiceClient
from sflow_rag.clients.schemas import AccessProfile, Directory


class OrgClient:
    """Các điểm cuối nội bộ của org-service mà rag-service dùng."""

    def __init__(self, client: ServiceClient) -> None:
        self._client = client

    def get_access_profile(self, context: CallContext) -> AccessProfile:
        """Hồ sơ quyền của người trong mã thông báo. Mã hỏng hay người không tồn tại → `UpstreamResponseError`."""
        return self._client.get_data("/internal/users/me/access-profile", AccessProfile, context)

    def get_directory(
        self,
        context: CallContext,
        department_ids: Collection[int] = (),
        role_ids: Collection[int] = (),
        user_ids: Collection[int] = (),
    ) -> Directory:
        """Tên của các id cần cho một trang, gọi một lần. Không có id nào thì không gọi."""
        if not (department_ids or role_ids or user_ids):
            return Directory(departments=[], roles=[], users=[])
        id_lists = {"departmentIds": department_ids, "roleIds": role_ids, "userIds": user_ids}
        params: QueryParams = {name: sorted(set(ids)) for name, ids in id_lists.items() if ids}
        return self._client.get_data("/internal/directory", Directory, context, params=params)
