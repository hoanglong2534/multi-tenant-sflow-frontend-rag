"""Dựng phản hồi của BE giả lập từ dữ liệu mẫu, bằng đúng mô hình mà rag-service dùng để đọc.

Cách tính bám hợp đồng tích hợp: chuỗi đơn vị lên tới gốc, vai trò trực tiếp hợp vai trò theo chức danh,
trạng thái hết hạn tự chuyển khi quá ngày.
"""

from datetime import date

from dev.be_stub.seed import SeedData, SeedTenant
from dev.dev_config import DevSettings
from sflow_rag.clients.schemas import (
    AccessProfile,
    TenantDatasource,
    TenantPackage,
    TenantRuntime,
    TenantStatus,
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
