"""Hồ sơ quyền của người hỏi, lấy từ org-service và đệm 30 giây theo người dùng.

Đổi quyền ở org-service có hiệu lực ở trợ lý chậm nhất 30 giây — cái giá đã chấp nhận khi không đọc thẳng bảng
phân quyền (khác tài liệu API: bộ đệm quyền dùng chung có xoá tường minh — EP-05-19).
"""

from sflow_rag.clients.http import CallContext, UpstreamResponseError
from sflow_rag.clients.org_client import OrgClient
from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.common.cache import Cache
from sflow_rag.common.errors import forbidden, unauthorized
from sflow_rag.security.jwt import Caller

PROFILE_TTL_SECONDS = 30
"""Thời hạn đệm hồ sơ quyền."""

UNAUTHORIZED_STATUS = 401
FORBIDDEN_STATUS = 403
NOT_FOUND_STATUS = 404


def profile_cache_key(tenant_code: str, user_id: int) -> str:
    """Khoá đệm hồ sơ quyền của một người."""
    return f"profile:{tenant_code}:{user_id}"


class AccessProfileService:
    """Đọc hồ sơ quyền, ưu tiên bản đệm."""

    def __init__(self, org_client: OrgClient, cache: Cache) -> None:
        self._org_client = org_client
        self._cache = cache

    def get(self, caller: Caller, context: CallContext) -> AccessProfile:
        """Hồ sơ quyền của người gọi. org-service từ chối mã thông báo hay không thấy người → 401; cấm → 403."""
        key = profile_cache_key(caller.tenant_code, caller.user_id)
        cached = self._cache.get(key)
        if cached is not None:
            return AccessProfile.model_validate_json(cached)
        try:
            profile = self._org_client.get_access_profile(context)
        except UpstreamResponseError as error:
            if error.status_code in (UNAUTHORIZED_STATUS, NOT_FOUND_STATUS):
                raise unauthorized() from error
            if error.status_code == FORBIDDEN_STATUS:
                raise forbidden() from error
            raise
        self._cache.set(key, profile.model_dump_json(by_alias=True), PROFILE_TTL_SECONDS)
        return profile
