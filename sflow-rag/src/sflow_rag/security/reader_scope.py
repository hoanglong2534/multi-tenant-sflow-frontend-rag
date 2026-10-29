"""Phạm vi đọc tài liệu tri thức của một người, dựng từ hồ sơ quyền — hàm thuần, không gọi mạng.

Người quản lý kho đọc mọi tài liệu. Người khác đọc tài liệu toàn doanh nghiệp, tài liệu gắn đơn vị của mình hoặc một
đơn vị cấp trên (tài liệu gắn đơn vị gồm cả đơn vị con), và tài liệu gắn một vai trò mình đang giữ.
"""

from dataclasses import dataclass

from sflow_rag.clients.schemas import AccessProfile

MANAGE_PERMISSION = "KNOWLEDGE_MANAGE"
"""Quyền quản lý tài liệu tri thức — người có quyền này đọc được mọi tài liệu."""


@dataclass(frozen=True)
class ReaderScope:
    """Những gì quyết một người đọc được tài liệu nào."""

    sees_all: bool
    """`True` với người quản lý kho."""
    department_chain: tuple[int, ...]
    """Đơn vị của người đọc rồi lần lượt các đơn vị cấp trên tới gốc."""
    role_ids: tuple[int, ...]
    """Vai trò người đọc đang giữ."""

    def can_read(self, scope_type: str, scope_dept_id: int | None, scope_role_id: int | None) -> bool:
        """Người này có đọc được một tài liệu có phạm vi như vậy không."""
        if self.sees_all or scope_type == "ALL":
            return True
        if scope_type == "DEPARTMENT":
            return scope_dept_id is not None and scope_dept_id in self.department_chain
        if scope_type == "ROLE":
            return scope_role_id is not None and scope_role_id in self.role_ids
        return False


def reader_scope(profile: AccessProfile) -> ReaderScope:
    """Phạm vi đọc của người trong hồ sơ quyền."""
    return ReaderScope(
        sees_all=MANAGE_PERMISSION in profile.permissions,
        department_chain=tuple(profile.department_chain),
        role_ids=tuple(profile.role_ids),
    )
