"""Điểm cuối thử nghiệm `GET /dev/whoami`: người gọi, quyền và CSDL đang phục vụ yêu cầu.

Dùng để thấy tận mắt cô lập dữ liệu: cùng một điểm cuối, mã thông báo của Minh Long thì CSDL trả về là
`tenant_minhlong`, của Đại Việt thì `tenant_daiviet`. Chỉ gắn khi chạy ở môi trường dev.
"""

from typing import Any

from fastapi import APIRouter
from pydantic import Field

from sflow_rag.common.envelope import CamelModel, ok
from sflow_rag.deps import ContextDep, ProfileDep, TenantConnectionDep, TenantDep
from sflow_rag.migrations.runner import current_version

router = APIRouter(prefix="/dev", tags=["Thử nghiệm (chỉ dev)"])


class WhoAmI(CamelModel):
    """Kết quả của điểm cuối thử nghiệm."""

    tenant_code: str = Field(description="Mã doanh nghiệp đọc từ mã thông báo")
    tenant_name: str = Field(description="Tên doanh nghiệp theo platform-service")
    package_name: str = Field(description="Gói đang dùng")
    user_id: int = Field(description="Người gọi")
    full_name: str = Field(description="Họ tên người gọi")
    department_chain: list[int] = Field(description="Đơn vị của người gọi rồi các đơn vị cấp trên")
    role_ids: list[int] = Field(description="Vai trò hiệu lực")
    permissions: list[str] = Field(description="Mã quyền hiệu lực")
    database: str = Field(description="CSDL mà kết nối của yêu cầu này đang trỏ tới — `SELECT current_database()`")
    database_user: str = Field(description="Tài khoản CSDL của kết nối — `SELECT current_user`")
    schema_version: int | None = Field(description="Phiên bản cấu trúc bảng tri thức đã áp")
    open_tenant_pools: int = Field(description="Số bể kết nối doanh nghiệp đang mở trong tiến trình")


@router.get("/whoami", summary="Người gọi và CSDL đang phục vụ")
def whoami(
    tenant: TenantDep, profile: ProfileDep, connection: TenantConnectionDep, context: ContextDep
) -> dict[str, Any]:
    """Đọc thẳng từ kết nối CSDL của yêu cầu để chứng minh yêu cầu đi đúng CSDL của doanh nghiệp."""
    row = connection.execute("SELECT current_database(), current_user").fetchone()
    database, database_user = (str(row[0]), str(row[1])) if row is not None else ("", "")
    result = WhoAmI(
        tenant_code=tenant.tenant_code,
        tenant_name=tenant.tenant_name,
        package_name=tenant.package.package_name,
        user_id=profile.user_id,
        full_name=profile.full_name,
        department_chain=profile.department_chain,
        role_ids=profile.role_ids,
        permissions=profile.permissions,
        database=database,
        database_user=database_user,
        schema_version=current_version(connection),
        open_tenant_pools=context.pools.open_count(),
    )
    return ok(result.model_dump(mode="json"))
