"""Ứng dụng FastAPI của BE giả lập — đóng vai platform-service, org-service, ticket-service lúc dev.

Chạy: `uv run uvicorn --factory dev.be_stub.app:create_stub_app --port 9000`. Hiện trả hai điểm cuối gọi ở mọi yêu
cầu: thông số chạy của doanh nghiệp và hồ sơ quyền của người hỏi. Kiểm `X-Internal-Token` và mã thông báo giống
service Java thật để rag-service đi đúng các nhánh lỗi.
"""

import hmac
from datetime import UTC, date, datetime, timedelta, timezone
from typing import Annotated, Any

import jwt
from fastapi import FastAPI, Header, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from dev.be_stub.builders import build_access_profile, build_runtime
from dev.be_stub.seed import SeedTenant, load_seed
from dev.dev_config import get_dev_settings
from sflow_rag.common.envelope import fail, ok
from sflow_rag.config import get_settings

VIETNAM_TIME = timezone(timedelta(hours=7))
"""Giờ Việt Nam — không đổi giờ theo mùa nên dùng độ lệch cố định."""

BEARER_PREFIX = "Bearer "

MESSAGES = {
    "MSG-16": "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.",
    "MSG-30": "Bạn không có quyền truy cập chức năng này.",
    "MSG-32": "Không tìm thấy nội dung bạn yêu cầu. Nội dung có thể đã bị xoá hoặc bạn không có quyền xem.",
}
"""Câu báo tiếng Việt của các lỗi BE giả lập trả — đủ để rag-service đọc mã, không cần dịch."""


class StubError(Exception):
    """Lỗi BE giả lập trả về, kèm mã HTTP và mã câu báo."""

    def __init__(self, status_code: int, code: str) -> None:
        super().__init__(code)
        self.status_code = status_code
        self.code = code


def today_in_vietnam() -> date:
    """Ngày hôm nay theo giờ Việt Nam."""
    return datetime.now(UTC).astimezone(VIETNAM_TIME).date()


def require_internal_token(x_internal_token: str | None) -> None:
    """Thiếu hoặc sai mã xác thực nội bộ thì từ chối, không nói rõ lý do."""
    expected = get_settings().sflow_internal_token.get_secret_value()
    if x_internal_token is None or not hmac.compare_digest(x_internal_token, expected):
        raise StubError(403, "MSG-30")


def find_tenant(tenant_code: str) -> SeedTenant:
    """Doanh nghiệp mẫu theo mã; không có thì 404."""
    tenant = load_seed().tenants.get(tenant_code)
    if tenant is None:
        raise StubError(404, "MSG-32")
    return tenant


def read_user_token(authorization: str | None) -> tuple[str, int]:
    """Kiểm mã thông báo của người dùng như service Java, trả (mã doanh nghiệp, id người dùng)."""
    if authorization is None or not authorization.startswith(BEARER_PREFIX):
        raise StubError(401, "MSG-16")
    token = authorization.removeprefix(BEARER_PREFIX)
    try:
        claims = jwt.decode(token, get_settings().jwt_key, algorithms=["HS256"], options={"require": ["sub", "exp"]})
    except jwt.InvalidTokenError as error:
        raise StubError(401, "MSG-16") from error
    tenant_code = claims.get("tenant")
    if not isinstance(tenant_code, str):
        raise StubError(403, "MSG-30")  # mã thông báo phạm vi nền tảng không dùng được ở đây
    subject = str(claims["sub"])
    if not subject.isdigit():
        raise StubError(401, "MSG-16")
    return tenant_code, int(subject)


def tenant_runtime(tenant_code: str, x_internal_token: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Thông số chạy của một doanh nghiệp — vai platform-service."""
    require_internal_token(x_internal_token)
    seed = load_seed()
    tenant = find_tenant(tenant_code)
    runtime = build_runtime(seed, tenant, get_dev_settings(), get_settings().aes_key, today_in_vietnam())
    return ok(runtime.model_dump(mode="json"))


def access_profile(
    authorization: Annotated[str | None, Header()] = None,
    x_internal_token: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    """Hồ sơ quyền của người trong mã thông báo — vai org-service."""
    require_internal_token(x_internal_token)
    tenant_code, user_id = read_user_token(authorization)
    tenant = find_tenant(tenant_code)
    profile = build_access_profile(load_seed(), tenant, user_id)
    if profile is None:
        raise StubError(404, "MSG-32")
    return ok(profile.model_dump(mode="json"))


async def handle_stub_error(_request: Request, error: Exception) -> JSONResponse:
    """Lỗi do BE giả lập chủ động trả, theo khuôn bốn khoá."""
    assert isinstance(error, StubError)  # noqa: S101  # FastAPI chỉ gọi hàm này với đúng loại lỗi đã đăng ký
    return JSONResponse(status_code=error.status_code, content=fail(error.code, MESSAGES[error.code]))


async def handle_not_found(_request: Request, error: Exception) -> JSONResponse:
    """Đường dẫn không có cũng trả khuôn bốn khoá, như service Java."""
    status_code = error.status_code if isinstance(error, StarletteHTTPException) else 500
    return JSONResponse(status_code=status_code, content=fail("MSG-32", MESSAGES["MSG-32"]))


def create_stub_app() -> FastAPI:
    """Tạo ứng dụng BE giả lập; đọc và kiểm dữ liệu mẫu ngay để dữ liệu sai thì dừng lúc khởi động."""
    load_seed()
    app = FastAPI(
        title="SFLOW — BE giả lập",
        description="Thay platform-service, org-service, ticket-service lúc dev. Chỉ trả đúng hợp đồng tích hợp.",
    )
    app.add_api_route(
        "/internal/tenants/{tenant_code}/runtime", tenant_runtime, methods=["GET"], tags=["platform-service"]
    )
    app.add_api_route("/internal/users/me/access-profile", access_profile, methods=["GET"], tags=["org-service"])
    app.add_exception_handler(StubError, handle_stub_error)
    app.add_exception_handler(StarletteHTTPException, handle_not_found)
    return app
