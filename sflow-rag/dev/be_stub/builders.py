"""Dựng phản hồi của BE giả lập từ dữ liệu mẫu, bằng đúng mô hình mà rag-service dùng để đọc.

Cách tính bám đúng service Java: chuỗi đơn vị lên tới gốc, vai trò trực tiếp hợp vai trò theo chức danh,
trạng thái hết hạn tự chuyển khi quá ngày, mức dùng theo tháng, khoá mô hình riêng mã hoá khi trả.
"""

from datetime import UTC, date, datetime

from dev.be_stub.seed import SeedData, SeedTenant
from dev.dev_config import DevSettings
from sflow_rag.clients.schemas import (
    AccessProfile,
    Directory,
    DirectoryDepartment,
    DirectoryRole,
    DirectoryUser,
    LlmKeyConfig,
    TenantDatasource,
    TenantPackage,
    TenantRuntime,
    TenantStatus,
    TenantUsage,
    UserStatus,
)
from sflow_rag.security.crypto import encrypt_text


def effective_status(tenant: SeedTenant, today: date) -> TenantStatus:
    """Trạng thái trả ra: đang hoạt động mà đã quá ngày hết hạn thì coi là hết hạn."""
    if tenant.status == TenantStatus.ACTIVE and today > tenant.expire_date:
        return TenantStatus.EXPIRED
    return tenant.status


def build_runtime(
    seed: SeedData, tenant: SeedTenant, dev_settings: DevSettings, aes_key: bytes, today: date
) -> TenantRuntime:
    """Thông số chạy của một doanh nghiệp; mật khẩu CSDL mã hoá bằng khoá dùng chung như platform-service làm."""
    package = seed.packages[tenant.package_code]
    password = dev_settings.tenant_db_password(tenant.tenant_code)
    return TenantRuntime(
        tenant_code=tenant.tenant_code,
        tenant_name=tenant.tenant_name,
        status=effective_status(tenant, today),
        effective_date=tenant.effective_date,
        expire_date=tenant.expire_date,
        datasource=TenantDatasource(
            host=dev_settings.dev_pg_host,
            port=dev_settings.dev_pg_port,
            db_name=f"tenant_{tenant.tenant_code}",
            db_user=f"tenant_{tenant.tenant_code}_app",
            db_password_encrypted=encrypt_text(password, aes_key),
        ),
        package=TenantPackage.model_validate(package.model_dump()),
    )


def build_directory(
    seed: SeedData, tenant: SeedTenant, department_ids: list[int], role_ids: list[int], user_ids: list[int]
) -> Directory:
    """Tên theo id như org-service trả; id không có trong doanh nghiệp thì bỏ qua, không báo lỗi."""
    departments = [
        DirectoryDepartment(id=department.id, name=department.name, parent_id=department.parent_id)
        for department in tenant.departments
        if department.id in department_ids
    ]
    roles: list[DirectoryRole] = []
    for role_id in role_ids:
        name = seed.role_name(tenant, role_id)
        if name is not None:
            roles.append(DirectoryRole(id=role_id, name=name))
    users = [DirectoryUser(id=user.id, full_name=user.full_name) for user in tenant.users if user.id in user_ids]
    return Directory(departments=departments, roles=roles, users=users)


LLM_KEY_SAVED_AT = datetime(2026, 10, 20, 3, 0, tzinfo=UTC)
"""Mốc lưu khoá riêng giả định của doanh nghiệp mẫu có khoá."""


def build_usage(tenant: SeedTenant, month: str, current_month: str, chunk_count: int | None) -> TenantUsage:
    """Mức dùng một tháng. Tháng hiện tại có số liệu khi có lượt hỏi hoặc rag-service đã báo số đoạn; tháng trước lấy
    từ lịch sử mẫu. `chunk_count` là số đoạn rag-service báo lần cuối (chỉ ghi cho tháng hiện tại)."""
    months = set(tenant.ai_call_history)
    if tenant.ai_calls_this_month > 0 or chunk_count is not None:
        months.add(current_month)
    if month == current_month:
        ai_calls = tenant.ai_calls_this_month
        chunks = chunk_count or 0
    else:
        ai_calls = tenant.ai_call_history.get(month, 0)
        chunks = 0
    return TenantUsage(
        month=month,
        has_data=month in months,
        ai_call_count=ai_calls,
        knowledge_chunk_count=chunks,
        months=sorted(months, reverse=True),
    )


def build_llm_key(tenant: SeedTenant, aes_key: bytes) -> LlmKeyConfig:
    """Khoá mô hình riêng của doanh nghiệp, mã hoá như org-service lưu; không có khoá thì cả hai trường rỗng."""
    if tenant.llm_api_key is None:
        return LlmKeyConfig(encrypted_key=None, updated_at=None)
    return LlmKeyConfig(encrypted_key=encrypt_text(tenant.llm_api_key, aes_key), updated_at=LLM_KEY_SAVED_AT)


def ai_tenant_codes(seed: SeedData, today: date) -> list[str]:
    """Mã các doanh nghiệp đang hoạt động, đã tới ngày hiệu lực, có gói bật trợ lý."""
    codes: list[str] = []
    for tenant in seed.tenants.values():
        is_serving = effective_status(tenant, today) == TenantStatus.ACTIVE and tenant.effective_date <= today
        if is_serving and seed.packages[tenant.package_code].ai_enabled:
            codes.append(tenant.tenant_code)
    return codes


def department_chain(tenant: SeedTenant, department_id: int | None) -> list[int]:
    """Đơn vị đã cho rồi lần lượt các đơn vị cha tới gốc; rỗng khi chưa xếp đơn vị."""
    chain: list[int] = []
    current_id = department_id
    while current_id is not None:
        department = tenant.find_department(current_id)
        if department is None or department.id in chain:
            break  # dữ liệu mẫu đã kiểm lúc đọc nên không xảy ra; chặn để không lặp vô hạn
        chain.append(department.id)
        current_id = department.parent_id
    return chain


def effective_role_ids(tenant: SeedTenant, user_id: int) -> list[int]:
    """Vai trò gán trực tiếp hợp vai trò mặc định của chức danh, không trùng, xếp tăng dần."""
    seed_user = tenant.find_user(user_id)
    if seed_user is None:
        return []
    role_ids = set(seed_user.role_ids)
    position = next((item for item in tenant.positions if item.id == seed_user.position_id), None)
    if position is not None:
        role_ids.update(position.role_ids)
    return sorted(role_ids)


def build_access_profile(seed: SeedData, tenant: SeedTenant, user_id: int) -> AccessProfile | None:
    """Hồ sơ quyền của một người dùng; `None` khi không có người đó."""
    seed_user = tenant.find_user(user_id)
    if seed_user is None:
        return None
    role_ids = effective_role_ids(tenant, user_id)
    permissions = sorted({code for role_id in role_ids for code in seed.role_permissions(tenant, role_id)})
    managed = sorted(department.id for department in tenant.departments if department.manager_id == user_id)
    return AccessProfile(
        user_id=seed_user.id,
        full_name=seed_user.full_name,
        status=UserStatus(seed_user.status),
        must_change_password=seed_user.must_change_password,
        language=seed_user.language,
        department_id=seed_user.department_id,
        department_chain=department_chain(tenant, seed_user.department_id),
        role_ids=role_ids,
        permissions=permissions,
        managed_department_ids=managed,
    )
