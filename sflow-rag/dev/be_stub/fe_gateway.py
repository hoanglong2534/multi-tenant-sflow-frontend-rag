"""Cổng cho giao diện SFLOW chạy với BE giả lập — chỉ dùng lúc dev, để mở các màn kho tri thức và trợ lý trên trình
duyệt mà không cần service Java.

Có hai phần:
- Vài điểm cuối mà khung giao diện cần trước khi vào màn trợ lý: thông tin màn đăng nhập, đăng nhập, đăng xuất, `/me`,
  thông báo (rỗng), bảng điều khiển (rỗng), cây đơn vị, vai trò, chức danh cho ô chọn phạm vi tài liệu. Dữ liệu lấy từ
  doanh nghiệp mẫu ở `seed/`.
- Chuyển tiếp nguyên vẹn `/api/t/ai/**`, `/api/t/knowledge/**` sang rag-service (mặc định `http://localhost:8086`).

**Đăng nhập không kiểm mật khẩu**: mọi tên đăng nhập có trong dữ liệu mẫu đều vào được — chỉ để thử giao diện.
Chạy giao diện trỏ vào đây: `VITE_DEV_PROXY_TARGET=http://127.0.0.1:9000 npx vite --mode http --port 5174`.
"""

import os
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Header, Request
from fastapi.responses import JSONResponse, Response, StreamingResponse
from starlette.background import BackgroundTask

from dev.be_stub.builders import build_access_profile, effective_status
from dev.be_stub.seed import SeedDepartment, SeedTenant, load_seed
from dev.mint_token import DEFAULT_HOURS, mint
from sflow_rag.clients.schemas import TenantStatus
from sflow_rag.common.clock import today_in_vietnam
from sflow_rag.common.envelope import fail, ok

RAG_URL = os.environ.get("STUB_RAG_URL", "http://127.0.0.1:8086")
"""Địa chỉ rag-service nhận các yêu cầu được chuyển tiếp. Ghi `127.0.0.1` thay `localhost`: trên Windows `localhost` thử
IPv6 trước, mỗi kết nối mới tới uvicorn (chỉ nghe IPv4) chậm thêm khoảng 2 giây."""

FORWARD_TIMEOUT_SECONDS = 120.0
"""Thời gian chờ tối đa một yêu cầu chuyển tiếp — đủ cho câu hỏi trợ lý gọi mô hình nhiều lượt."""

HOP_BY_HOP_HEADERS = {"host", "content-length", "connection", "keep-alive", "transfer-encoding", "accept-encoding"}
"""Tiêu đề không chép khi chuyển tiếp (thuộc về từng chặng kết nối)."""

TENANT_ADMIN_ROLE_CODE = "TENANT_ADMIN"
"""Mã vai trò quản trị doanh nghiệp trong danh mục vai trò mẫu."""

router = APIRouter(tags=["cổng giao diện (dev)"])


class GatewayError(Exception):
    """Lỗi cổng trả về theo khuôn chung, kèm mã HTTP, mã câu báo và câu báo."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(code)
        self.status_code = status_code
        self.code = code
        self.message = message


def _tenant(tenant_code: str) -> SeedTenant:
    tenant = load_seed().tenants.get(tenant_code)
    if tenant is None:
        raise GatewayError(404, "MSG-32", "Không tìm thấy doanh nghiệp.")
    return tenant


def _identity(authorization: str | None) -> tuple[SeedTenant, int]:
    """Doanh nghiệp và id người dùng trong mã thông báo — dùng lại cách kiểm của BE giả lập."""
    from dev.be_stub.app import StubError, read_user_token  # nạp muộn để tránh vòng nạp với app.py

    try:
        tenant_code, user_id = read_user_token(authorization)
    except StubError as error:
        raise GatewayError(
            error.status_code, error.code, "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
        ) from error
    return _tenant(tenant_code), user_id


def _branding(tenant: SeedTenant) -> dict[str, Any]:
    return {"code": tenant.tenant_code, "displayName": tenant.tenant_name, "logoUrl": None, "primaryColor": None}


def _department_code(department: SeedDepartment) -> str:
    # Dữ liệu mẫu không có mã đơn vị — tự đặt theo id để ô chọn có nhãn
    return f"DV{department.id:02d}"


def _department_tree(tenant: SeedTenant, parent_id: int | None) -> list[dict[str, Any]]:
    children = [department for department in tenant.departments if department.parent_id == parent_id]
    return [
        {
            "id": department.id,
            "deptCode": _department_code(department),
            "deptName": department.name,
            "children": _department_tree(tenant, department.id),
        }
        for department in children
    ]


def _page_meta(total: int) -> dict[str, Any]:
    return {"page": 0, "size": max(total, 1), "totalElements": total, "totalPages": 1, "sort": None}


@router.get("/api/t/{tenant_code}/auth/login-info")
def login_info(tenant_code: str) -> dict[str, Any]:
    """Thông tin màn đăng nhập doanh nghiệp."""
    tenant = _tenant(tenant_code)
    return ok(
        {
            "tenantCode": tenant.tenant_code,
            "displayName": tenant.tenant_name,
            "logoUrl": None,
            "primaryColor": None,
            "defaultLanguage": "vi",
        }
    )


@router.post("/api/t/{tenant_code}/auth/login")
def login(tenant_code: str, body: dict[str, Any]) -> dict[str, Any]:
    """Đăng nhập theo tên đăng nhập trong dữ liệu mẫu; không kiểm mật khẩu (chỉ dev)."""
    tenant = _tenant(tenant_code)
    username = str(body.get("username", "")).strip().lower()
    seed_user = next((user for user in tenant.users if user.username.lower() == username), None)
    if seed_user is None:
        raise GatewayError(401, "MSG-10", "Tên đăng nhập hoặc mật khẩu không đúng.")
    expires_at = datetime.now(UTC) + timedelta(hours=DEFAULT_HOURS)
    return ok(
        {
            "token": mint(tenant.tenant_code, seed_user.id, DEFAULT_HOURS),
            "expiresAt": expires_at.isoformat(),
            "mustChangePassword": False,
            "privacyNoticeRequired": False,
            "user": {
                "id": seed_user.id,
                "username": seed_user.username,
                "fullName": seed_user.full_name,
                "language": seed_user.language,
            },
        }
    )


@router.post("/api/t/auth/logout")
def logout() -> dict[str, Any]:
    """Đăng xuất — mã thông báo dev không thu hồi được, chỉ trả thành công."""
    return ok(None)


@router.get("/api/t/me")
def me(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Người đang đăng nhập: danh tính, quyền, mô-đun theo gói, nhận diện doanh nghiệp."""
    tenant, user_id = _identity(authorization)
    seed = load_seed()
    profile = build_access_profile(seed, tenant, user_id)
    seed_user = tenant.find_user(user_id)
    if profile is None or seed_user is None:
        raise GatewayError(401, "MSG-16", "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.")
    package = seed.packages[tenant.package_code]
    role_codes = {role.code for role in tenant.roles if role.id in profile.role_ids}
    is_active = effective_status(tenant, today_in_vietnam()) == TenantStatus.ACTIVE
    return ok(
        {
            "user": {
                "id": seed_user.id,
                "username": seed_user.username,
                "fullName": seed_user.full_name,
                "avatarUrl": None,
                "language": seed_user.language,
                "departmentId": seed_user.department_id,
                "positionId": seed_user.position_id,
            },
            "tenant": _branding(tenant),
            "permissions": profile.permissions,
            "isTenantAdmin": TENANT_ADMIN_ROLE_CODE in role_codes,
            "managedDepartmentIds": profile.managed_department_ids,
            "actingFor": [],
            "modules": {"tickets": is_active, "report": is_active, "ai": is_active and package.ai_enabled},
            "mustChangePassword": seed_user.must_change_password,
            "privacyNoticeRequired": False,
        }
    )


@router.get("/api/t/notifications")
def notifications(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Danh sách thông báo — BE giả lập không có thông báo."""
    _identity(authorization)
    return ok([], _page_meta(0))


@router.get("/api/t/notifications/unread-count")
def unread_count(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Số thông báo chưa đọc — luôn 0."""
    _identity(authorization)
    return ok({"count": 0})


@router.get("/api/reports/dashboard")
def dashboard(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Bảng điều khiển trang chủ — chỉ các khối bắt buộc, rỗng."""
    _identity(authorization)
    return ok({"mine": {"pendingCount": 0, "overdueCount": 0, "items": []}, "reportLinks": False})


@router.get("/api/orgs/departments/tree")
def departments_tree(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Cây đơn vị cho ô chọn phạm vi tài liệu."""
    tenant, _ = _identity(authorization)
    return ok(_department_tree(tenant, None))


@router.get("/api/t/roles")
def roles(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Vai trò cho ô chọn phạm vi tài liệu."""
    tenant, _ = _identity(authorization)
    seed = load_seed()
    rows = [
        {
            "id": role.id,
            "roleCode": role.code,
            "roleName": seed.role_name(tenant, role.id) or role.code,
            "isSystem": role.code == TENANT_ADMIN_ROLE_CODE,
            "permissionCount": len(seed.role_permissions(tenant, role.id)),
            "holderCount": 0,
            "description": None,
            "createdAt": "2026-10-01T00:00:00Z",
        }
        for role in tenant.roles
    ]
    return ok(rows, _page_meta(len(rows)))


@router.get("/api/t/positions")
def positions(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Chức danh cho ô chọn phạm vi."""
    tenant, _ = _identity(authorization)
    rows = [
        {
            "id": position.id,
            "positionCode": f"CD{position.id:02d}",
            "positionName": position.name,
            "rankLevel": position.rank_level,
        }
        for position in tenant.positions
    ]
    return ok(rows, _page_meta(len(rows)))


async def forward_to_rag(request: Request) -> Response:
    """Chuyển nguyên yêu cầu sang rag-service và trả nguyên phản hồi (kể cả tệp tải về) theo dạng luồng."""
    headers = {key: value for key, value in request.headers.items() if key.lower() not in HOP_BY_HOP_HEADERS}
    client = httpx.AsyncClient(base_url=RAG_URL, timeout=FORWARD_TIMEOUT_SECONDS)
    outgoing = client.build_request(
        request.method, request.url.path, params=request.query_params, headers=headers, content=request.stream()
    )
    try:
        upstream = await client.send(outgoing, stream=True)
    except httpx.TransportError:
        await client.aclose()
        return JSONResponse(status_code=502, content=fail("MSG-50", f"Không kết nối được rag-service ở {RAG_URL}"))

    async def close() -> None:
        await upstream.aclose()
        await client.aclose()

    response_headers = {
        key: value
        for key, value in upstream.headers.items()
        if key.lower() not in HOP_BY_HOP_HEADERS | {"content-encoding"}
    }
    return StreamingResponse(
        upstream.aiter_raw(),
        status_code=upstream.status_code,
        headers=response_headers,
        background=BackgroundTask(close),
    )


async def handle_gateway_error(_request: Request, error: Exception) -> JSONResponse:
    """Lỗi do cổng chủ động trả, theo khuôn bốn khoá."""
    assert isinstance(error, GatewayError)  # noqa: S101  # FastAPI chỉ gọi hàm này với đúng loại lỗi đã đăng ký
    return JSONResponse(status_code=error.status_code, content=fail(error.code, error.message))


for prefix in ("/api/t/ai", "/api/t/knowledge"):
    router.add_api_route(
        prefix + "/{rest:path}",
        forward_to_rag,
        methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        include_in_schema=False,
    )
