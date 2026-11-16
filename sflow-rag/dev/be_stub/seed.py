"""Đọc và kiểm dữ liệu mẫu của BE giả lập ở `dev/be_stub/seed/`: danh mục quyền, gói, ba doanh nghiệp mẫu kèm đơn mẫu.

Dữ liệu sai (id trỏ tới chỗ không có, cây đơn vị sai cấp) báo lỗi ngay lúc đọc, nêu rõ doanh nghiệp và id.
"""

import json
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Self

from pydantic import Field, model_validator

from sflow_rag.clients.schemas import TenantStatus, UserStatus
from sflow_rag.common.envelope import CamelModel

SEED_DIR = Path(__file__).parent / "seed"
"""Thư mục chứa các tệp dữ liệu mẫu."""

TENANT_CODES = ("anphat", "minhlong", "daiviet")
"""Ba doanh nghiệp mẫu theo phụ lục dữ liệu mẫu của tài liệu yêu cầu — mỗi doanh nghiệp có CSDL dev riêng."""

BRANCH_TENANT_CODES = ("tamkhoa", "hethan", "chuamo")
"""Doanh nghiệp chỉ để thử nhánh lỗi: tạm khoá, đã hết hạn, chưa tới ngày hiệu lực — không có CSDL vì bị chặn trước."""

ALL_TENANT_CODES = TENANT_CODES + BRANCH_TENANT_CODES
"""Mọi doanh nghiệp BE giả lập biết."""

MAX_ORG_LEVELS = 5
"""Tối đa 5 cấp tổ chức, tính cả cấp gốc."""


class TemplateRole(CamelModel):
    """Vai trò mẫu nạp sẵn cho mọi doanh nghiệp."""

    code: str
    name: str
    is_system: bool
    permissions: list[str]


class Catalog(CamelModel):
    """Danh mục cố định: 37 quyền và 3 vai trò mẫu."""

    permissions: list[str]
    template_roles: list[TemplateRole]


class SeedPackage(CamelModel):
    """Một gói dịch vụ mẫu."""

    package_code: str
    package_name: str
    ai_enabled: bool
    max_ai_calls_per_month: int | None
    max_knowledge_chunks: int | None
    storage_limit_gb: int | None


class PackageList(CamelModel):
    """Tệp các gói dịch vụ."""

    packages: list[SeedPackage]


class SeedDepartment(CamelModel):
    """Một đơn vị trong cây tổ chức."""

    id: int
    name: str
    level_order: int = Field(ge=1, le=MAX_ORG_LEVELS, description="Cấp của đơn vị, gốc là 1")
    parent_id: int | None
    manager_id: int | None


class SeedRole(CamelModel):
    """Vai trò của doanh nghiệp. Vai trò mẫu chỉ khai `id`, `code`; tên và quyền lấy từ danh mục."""

    id: int
    code: str
    name: str | None = None
    permissions: list[str] | None = None


class SeedPosition(CamelModel):
    """Chức danh kèm các vai trò gán mặc định cho người giữ chức danh."""

    id: int
    name: str
    rank_level: int
    role_ids: list[int]


class SeedUser(CamelModel):
    """Một người dùng của doanh nghiệp."""

    id: int
    username: str
    full_name: str
    status: UserStatus
    must_change_password: bool
    language: str = Field(pattern=r"^(vi|en)$")
    department_id: int | None
    position_id: int | None
    role_ids: list[int] = Field(description="Vai trò gán trực tiếp, chưa kể vai trò theo chức danh")


class SeedTicketStep(CamelModel):
    """Một bước của đơn mẫu. Mốc thời gian ghi theo số giờ tính từ lúc BE giả lập trả lời, để trạng thái quá hạn
    không đổi theo ngày chạy."""

    id: int
    step_no: int = Field(ge=1)
    step_name: str
    status: str = Field(pattern=r"^(WAITING|IN_PROGRESS|DONE|FORWARDED|SKIPPED)$")
    assignee_id: int | None
    delegated_from_id: int | None = Field(description="Người uỷ quyền khi bước do người được uỷ quyền xử lý")
    started_hours_ago: int | None
    completed_hours_ago: int | None
    due_in_hours: int | None = Field(description="Hạn còn bao nhiêu giờ; âm là đã quá hạn")


class SeedTicket(CamelModel):
    """Một đơn mẫu — chỉ những gì bốn hàm tra cứu của trợ lý cần."""

    id: int
    ticket_code: str | None = Field(description="Mã đơn; `null` khi còn là bản nháp")
    form_id: int
    form_code: str
    form_name: str
    category_name: str | None
    creator_id: int
    status: str = Field(pattern=r"^(DRAFT|PENDING|REVISION_REQUESTED|APPROVED|REJECTED|CANCELLED|RECALLED)$")
    priority: str = Field(pattern=r"^(LOW|NORMAL|HIGH|URGENT)$")
    created_hours_ago: int
    submitted_hours_ago: int | None
    completed_hours_ago: int | None
    steps: list[SeedTicketStep]

    def current_step(self) -> SeedTicketStep | None:
        """Bước đang xử lý; `None` khi đơn không còn bước chờ."""
        return next((step for step in self.steps if step.status == "IN_PROGRESS"), None)


class SeedTenant(CamelModel):
    """Một doanh nghiệp mẫu và toàn bộ dữ liệu tổ chức của nó."""

    tenant_code: str
    tenant_name: str
    package_code: str
    status: TenantStatus
    effective_date: date
    expire_date: date
    org_levels: list[str] = Field(min_length=1, max_length=MAX_ORG_LEVELS)
    departments: list[SeedDepartment]
    roles: list[SeedRole]
    positions: list[SeedPosition]
    users: list[SeedUser]
    ticket_attachment_bytes: int = Field(default=0, ge=0, description="Tổng dung lượng tệp đính kèm đơn, byte")
    ai_calls_this_month: int = Field(default=0, ge=0, description="Lượt hỏi trợ lý của tháng hiện tại")
    ai_call_history: dict[str, int] = Field(
        default_factory=dict, description="Lượt hỏi các tháng trước, khoá `yyyy-MM` — tháng có khoá là tháng có số liệu"
    )
    llm_api_key: str | None = Field(
        default=None, description="Khoá mô hình riêng dạng chữ thuần (khoá giả lúc dev); BE giả lập mã hoá khi trả"
    )
    tickets: list[SeedTicket] = Field(default_factory=list, description="Đơn mẫu cho các hàm tra cứu của trợ lý")

    @model_validator(mode="after")
    def check_references(self) -> Self:
        """Mọi id tham chiếu phải có thật; đơn vị con đúng một cấp dưới đơn vị cha."""
        department_by_id = {department.id: department for department in self.departments}
        role_ids = {role.id for role in self.roles}
        position_ids = {position.id for position in self.positions}
        user_ids = {seed_user.id for seed_user in self.users}
        for department in self.departments:
            self._check_department(department, department_by_id, user_ids)
        for position in self.positions:
            self._require_all(position.role_ids, role_ids, f"chức danh {position.id}", "vai trò")
        for seed_user in self.users:
            self._check_user(seed_user, department_by_id, position_ids, role_ids)
        for seed_ticket in self.tickets:
            people = [seed_ticket.creator_id]
            people += [step.assignee_id for step in seed_ticket.steps if step.assignee_id is not None]
            people += [step.delegated_from_id for step in seed_ticket.steps if step.delegated_from_id is not None]
            self._require_all(people, user_ids, f"đơn {seed_ticket.id}", "người dùng")
        ticket_ids = [seed_ticket.id for seed_ticket in self.tickets]
        if len(set(ticket_ids)) != len(ticket_ids):
            raise ValueError(f"{self.tenant_code}: khoá đơn mẫu bị trùng")
        return self

    def _check_department(
        self, department: SeedDepartment, department_by_id: dict[int, SeedDepartment], user_ids: set[int]
    ) -> None:
        where = f"{self.tenant_code}: đơn vị {department.id}"
        if department.level_order > len(self.org_levels):
            raise ValueError(
                f"{where} ở cấp {department.level_order} nhưng doanh nghiệp chỉ khai {len(self.org_levels)} cấp"
            )
        if department.manager_id is not None and department.manager_id not in user_ids:
            raise ValueError(f"{where} có trưởng đơn vị {department.manager_id} không tồn tại")
        if department.parent_id is None:
            if department.level_order != 1:
                raise ValueError(f"{where} không có đơn vị cha nên phải ở cấp 1")
            return
        parent = department_by_id.get(department.parent_id)
        if parent is None:
            raise ValueError(f"{where} có đơn vị cha {department.parent_id} không tồn tại")
        if department.level_order != parent.level_order + 1:
            raise ValueError(f"{where} phải ở cấp {parent.level_order + 1}, ngay dưới đơn vị cha")

    def _check_user(
        self,
        seed_user: SeedUser,
        department_by_id: dict[int, SeedDepartment],
        position_ids: set[int],
        role_ids: set[int],
    ) -> None:
        where = f"người dùng {seed_user.id}"
        if seed_user.department_id is not None and seed_user.department_id not in department_by_id:
            raise ValueError(f"{self.tenant_code}: {where} thuộc đơn vị {seed_user.department_id} không tồn tại")
        if seed_user.position_id is not None and seed_user.position_id not in position_ids:
            raise ValueError(f"{self.tenant_code}: {where} giữ chức danh {seed_user.position_id} không tồn tại")
        self._require_all(seed_user.role_ids, role_ids, where, "vai trò")

    def _require_all(self, wanted: list[int], existing: set[int], owner: str, kind: str) -> None:
        missing = sorted(set(wanted) - existing)
        if missing:
            raise ValueError(f"{self.tenant_code}: {owner} trỏ tới {kind} không tồn tại: {missing}")

    def find_user(self, user_id: int) -> SeedUser | None:
        """Người dùng theo id; `None` khi không có."""
        return next((seed_user for seed_user in self.users if seed_user.id == user_id), None)

    def find_department(self, department_id: int) -> SeedDepartment | None:
        """Đơn vị theo id; `None` khi không có."""
        return next((department for department in self.departments if department.id == department_id), None)


class SeedData(CamelModel):
    """Toàn bộ dữ liệu mẫu đã đọc và kiểm."""

    catalog: Catalog
    packages: dict[str, SeedPackage]
    tenants: dict[str, SeedTenant]

    def role_name(self, tenant: SeedTenant, role_id: int) -> str | None:
        """Tên vai trò; vai trò mẫu lấy tên từ danh mục. `None` khi doanh nghiệp không có vai trò này."""
        role = next((role for role in tenant.roles if role.id == role_id), None)
        if role is None:
            return None
        if role.name is not None:
            return role.name
        template = next((item for item in self.catalog.template_roles if item.code == role.code), None)
        return template.name if template is not None else role.code

    def role_permissions(self, tenant: SeedTenant, role_id: int) -> list[str]:
        """Mã quyền của một vai trò; vai trò mẫu lấy quyền từ danh mục."""
        role = next(role for role in tenant.roles if role.id == role_id)
        if role.permissions is not None:
            return role.permissions
        template = next((item for item in self.catalog.template_roles if item.code == role.code), None)
        if template is None:
            raise ValueError(f"{tenant.tenant_code}: vai trò {role.code} không khai quyền và không phải vai trò mẫu")
        return template.permissions


def _read_json(name: str) -> object:
    return json.loads((SEED_DIR / f"{name}.json").read_text(encoding="utf-8"))


def _check_permission_codes(data: SeedData) -> None:
    known = set(data.catalog.permissions)
    for tenant in data.tenants.values():
        if tenant.package_code not in data.packages:
            raise ValueError(f"{tenant.tenant_code}: gói {tenant.package_code} không có trong danh sách gói")
        for role in tenant.roles:
            unknown = sorted(set(data.role_permissions(tenant, role.id)) - known)
            if unknown:
                raise ValueError(
                    f"{tenant.tenant_code}: vai trò {role.code} có quyền không có trong danh mục: {unknown}"
                )


@lru_cache(maxsize=1)
def load_seed() -> SeedData:
    """Đọc toàn bộ dữ liệu mẫu một lần và kiểm chéo giữa các tệp."""
    catalog = Catalog.model_validate(_read_json("catalog"))
    package_list = PackageList.model_validate(_read_json("packages"))
    tenants = {code: SeedTenant.model_validate(_read_json(code)) for code in ALL_TENANT_CODES}
    data = SeedData(
        catalog=catalog,
        packages={package.package_code: package for package in package_list.packages},
        tenants=tenants,
    )
    _check_permission_codes(data)
    return data
