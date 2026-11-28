"""Gọi org-service: hồ sơ quyền của người hỏi, tên đơn vị / vai trò / người dùng theo id (chuyển tiếp mã thông báo
của người hỏi — org-service tự kiểm); khoá mô hình riêng của doanh nghiệp và nhật ký hoạt động của doanh nghiệp (mã
doanh nghiệp trên đường dẫn, việc nền cũng gọi được)."""

from collections.abc import Collection

from sflow_rag.clients.http import CallContext, QueryParams, ServiceClient
from sflow_rag.clients.schemas import AccessProfile, AuditLogCreated, AuditLogEntry, Directory, LlmKeyConfig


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

    def get_llm_key(self, tenant_code: str) -> LlmKeyConfig:
        """Khoá mô hình riêng đã mã hoá của doanh nghiệp; `encrypted_key` rỗng khi doanh nghiệp dùng khoá nền tảng."""
        return self._client.get_data(_llm_key_path(tenant_code), LlmKeyConfig, CallContext())

    def put_llm_key(self, tenant_code: str, encrypted_key: str) -> LlmKeyConfig:
        """Lưu khoá riêng đã mã hoá — org-service chỉ cất chuỗi, không giải mã. Trả cấu hình sau khi lưu."""
        body = {"encryptedKey": encrypted_key}
        return self._client.send_data("PUT", _llm_key_path(tenant_code), LlmKeyConfig, CallContext(), body=body)

    def delete_llm_key(self, tenant_code: str) -> None:
        """Gỡ khoá riêng — doanh nghiệp quay về khoá của nền tảng."""
        self._client.send("DELETE", _llm_key_path(tenant_code), CallContext())

    def write_audit_log(self, tenant_code: str, entry: AuditLogEntry) -> AuditLogCreated:
        """Ghi một dòng nhật ký hoạt động của doanh nghiệp. Lệnh ghi nên bộ gọi chung không tự thử lại."""
        path = f"/internal/tenants/{tenant_code}/audit-logs"
        body = entry.model_dump(mode="json", by_alias=True)
        return self._client.send_data("POST", path, AuditLogCreated, CallContext(), body=body)


def _llm_key_path(tenant_code: str) -> str:
    return f"/internal/tenants/{tenant_code}/settings/llm-key"
