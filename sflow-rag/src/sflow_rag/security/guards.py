"""Kiểm tài khoản và quyền của người hỏi trên hồ sơ quyền — hàm thuần, không gọi mạng."""

from sflow_rag.clients.schemas import AccessProfile, UserStatus
from sflow_rag.common.errors import forbidden, unauthorized
from sflow_rag.common.messages import PERMISSION_NAMES, Language, localized

OR_WORD = {Language.VI: " hoặc ", Language.EN: " or "}
"""Chữ nối tên các quyền khi chức năng nhận một trong nhiều quyền."""


def check_account(profile: AccessProfile) -> None:
    """Tài khoản bị khoá → 403 "tài khoản đang bị khoá"; đã ngừng, xoá, ẩn danh → 401; phải đổi mật khẩu → 403."""
    if profile.status == UserStatus.LOCKED:
        raise forbidden("MSG-12")
    if profile.status != UserStatus.ACTIVE:
        raise unauthorized()
    if profile.must_change_password:
        raise forbidden()


def require_any_permission(profile: AccessProfile, permissions: tuple[str, ...], language: Language) -> None:
    """Người hỏi phải có ít nhất một quyền trong danh sách; không có → 403 nêu tên quyền bằng ngôn ngữ nghiệp vụ."""
    if any(code in profile.permissions for code in permissions):
        return
    names = OR_WORD[language].join(localized(PERMISSION_NAMES, code, language) for code in permissions)
    raise forbidden("MSG-30", {"quyen": names})
