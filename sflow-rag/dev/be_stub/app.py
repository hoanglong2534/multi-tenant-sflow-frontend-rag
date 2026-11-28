"""Ứng dụng FastAPI của BE giả lập — đóng vai platform-service, org-service, ticket-service lúc dev.

Chạy: `uv run uvicorn --factory dev.be_stub.app:create_stub_app --port 9000`. Trả các điểm cuối nội bộ trong hợp
đồng tích hợp mà rag-service đang dùng: thông số chạy, danh sách doanh nghiệp có trợ lý, mức dùng theo tháng (vai
platform-service, kèm giữ chỗ và hoàn lượt hỏi); hồ sơ quyền, tên theo id, xem / lưu / gỡ khoá mô hình riêng, ghi
nhật ký hoạt động (vai org-service); dung lượng tệp đính kèm, cấu trúc mẫu đơn, năm danh sách đơn và chi tiết đơn của
API đơn công khai (vai ticket-service). Kiểm
`X-Internal-Token` và mã thông báo giống service Java thật để rag-service đi đúng các nhánh lỗi.
"""

import hmac
import re
from collections.abc import Callable
from typing import Annotated, Any

import jwt
from fastapi import FastAPI, Header, Query, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from dev.be_stub import fe_gateway
from dev.be_stub.builders import (
    ai_tenant_codes,
    build_access_profile,
    build_directory,
    build_llm_key,
    build_runtime,
    build_usage,
)
from dev.be_stub.seed import SeedTenant, load_seed
from dev.be_stub.tickets import (
    DEFAULT_PAGE_SIZE,
    ListQuery,
    TicketAccessError,
    TicketList,
    Viewer,
    detail,
    find_visible,
    form_structure,
    list_tickets,
    viewer_of,
)
from dev.dev_config import get_dev_settings
from sflow_rag.clients.schemas import AuditLogEntry, LlmKeyConfig
from sflow_rag.clients.ticket_client import TICKET_API_PREFIX
from sflow_rag.common.clock import now_utc, today_in_vietnam
from sflow_rag.common.envelope import fail, ok
from sflow_rag.config import get_settings

BEARER_PREFIX = "Bearer "
"""Tiền tố của tiêu đề Authorization."""

MONTH_PATTERN = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
"""Tháng dạng `yyyy-MM`."""

MAX_DIRECTORY_IDS = 200
"""Số id tối đa mỗi loại trong một lần hỏi tên."""

KNOWLEDGE_CHUNK_COUNTS: dict[str, int] = {}
"""Số đoạn tri thức rag-service đã báo, theo mã doanh nghiệp — để kiểm thử đọc lại."""

AI_CALL_DELTAS: dict[str, int] = {}
"""Số lượt hỏi đã giữ chỗ trừ số đã hoàn trong tháng hiện tại, cộng vào số mẫu của dữ liệu seed — kiểm thử đặt trực
tiếp để giả lập doanh nghiệp đã hết lượt."""

LLM_KEY_OVERRIDES: dict[str, LlmKeyConfig] = {}
"""Khoá riêng rag-service đã lưu hoặc gỡ, theo mã doanh nghiệp — đè lên khoá trong dữ liệu mẫu, chỉ giữ trong bộ nhớ."""

AUDIT_LOGS: list[tuple[str, AuditLogEntry]] = []
"""Các dòng nhật ký hoạt động rag-service nhờ ghi, kèm mã doanh nghiệp — để kiểm thử đọc lại."""

ENCRYPTED_KEY_MAX_CHARS = 500
"""Độ dài tối đa bản mã hoá của khoá — bằng cột lưu khoá ở org-service."""

MESSAGES = {
    "MSG-16": "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.",
    "MSG-58": "Dữ liệu gửi lên chưa hợp lệ.",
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


def ai_tenants(
    ai_enabled: Annotated[bool, Query(alias="aiEnabled")] = True,
    x_internal_token: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    """Danh sách doanh nghiệp đang hoạt động có trợ lý — vai platform-service. Chỉ hỗ trợ `aiEnabled=true`."""
    require_internal_token(x_internal_token)
    if not ai_enabled:
        raise StubError(400, "MSG-58")
    codes = ai_tenant_codes(load_seed(), today_in_vietnam())
    return ok([{"tenantCode": code} for code in codes])


def set_knowledge_chunks(
    tenant_code: str,
    body: dict[str, Any],
    x_internal_token: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    """Ghi số đoạn tri thức của tháng hiện tại — vai platform-service. BE giả lập chỉ giữ trong bộ nhớ."""
    require_internal_token(x_internal_token)
    find_tenant(tenant_code)
    count = body.get("count")
    if not isinstance(count, int) or count < 0:
        raise StubError(400, "MSG-58")
    KNOWLEDGE_CHUNK_COUNTS[tenant_code] = count
    return ok({"month": today_in_vietnam().strftime("%Y-%m"), "count": count})


def tenant_usage(
    tenant_code: str,
    month: str | None = None,
    x_internal_token: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    """Mức dùng một tháng của doanh nghiệp — vai platform-service. Thiếu `month` thì lấy tháng hiện tại."""
    require_internal_token(x_internal_token)
    tenant = find_tenant(tenant_code)
    current_month = today_in_vietnam().strftime("%Y-%m")
    wanted = month if month is not None else current_month
    if not MONTH_PATTERN.match(wanted):
        raise StubError(400, "MSG-58")
    usage = build_usage(tenant, wanted, current_month, KNOWLEDGE_CHUNK_COUNTS.get(tenant_code))
    if wanted == current_month:
        usage.ai_call_count += AI_CALL_DELTAS.get(tenant_code, 0)
    return ok(usage.model_dump(mode="json"))


def _ai_calls_used(tenant: SeedTenant) -> int:
    return tenant.ai_calls_this_month + AI_CALL_DELTAS.get(tenant.tenant_code, 0)


def reserve_ai_call(tenant_code: str, x_internal_token: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Giữ chỗ một lượt hỏi tháng hiện tại — vai platform-service. Hết lượt trả `granted: false`, không phải lỗi."""
    require_internal_token(x_internal_token)
    tenant = find_tenant(tenant_code)
    limit = load_seed().packages[tenant.package_code].max_ai_calls_per_month
    granted = limit is None or _ai_calls_used(tenant) < limit
    if granted:
        AI_CALL_DELTAS[tenant_code] = AI_CALL_DELTAS.get(tenant_code, 0) + 1
    month = today_in_vietnam().strftime("%Y-%m")
    return ok({"granted": granted, "month": month, "used": _ai_calls_used(tenant), "limit": limit})


def release_ai_call(
    tenant_code: str, body: dict[str, Any], x_internal_token: Annotated[str | None, Header()] = None
) -> dict[str, Any]:
    """Hoàn một lượt đã giữ chỗ — vai platform-service. BE giả lập chỉ giữ số của tháng hiện tại; tháng khác thì không
    đổi gì."""
    require_internal_token(x_internal_token)
    tenant = find_tenant(tenant_code)
    month = body.get("month")
    if not isinstance(month, str) or not MONTH_PATTERN.match(month):
        raise StubError(400, "MSG-58")
    if month == today_in_vietnam().strftime("%Y-%m") and _ai_calls_used(tenant) > 0:
        AI_CALL_DELTAS[tenant_code] = AI_CALL_DELTAS.get(tenant_code, 0) - 1
    return ok({"month": month, "used": _ai_calls_used(tenant)})


def _current_llm_key(tenant_code: str) -> LlmKeyConfig:
    override = LLM_KEY_OVERRIDES.get(tenant_code)
    if override is not None:
        return override
    return build_llm_key(find_tenant(tenant_code), get_settings().aes_key)


def llm_key(tenant_code: str, x_internal_token: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Khoá mô hình riêng đã mã hoá của doanh nghiệp — vai org-service."""
    require_internal_token(x_internal_token)
    find_tenant(tenant_code)
    return ok(_current_llm_key(tenant_code).model_dump(mode="json"))


def save_llm_key(
    tenant_code: str, body: dict[str, Any], x_internal_token: Annotated[str | None, Header()] = None
) -> dict[str, Any]:
    """Cất khoá riêng đã mã hoá — vai org-service: chỉ lưu chuỗi, không giải mã."""
    require_internal_token(x_internal_token)
    find_tenant(tenant_code)
    encrypted = body.get("encryptedKey")
    if not isinstance(encrypted, str) or not encrypted or len(encrypted) > ENCRYPTED_KEY_MAX_CHARS:
        raise StubError(400, "MSG-58")
    LLM_KEY_OVERRIDES[tenant_code] = LlmKeyConfig(encrypted_key=encrypted, updated_at=now_utc())
    return ok(LLM_KEY_OVERRIDES[tenant_code].model_dump(mode="json"))


def delete_llm_key(tenant_code: str, x_internal_token: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Gỡ khoá riêng — vai org-service."""
    require_internal_token(x_internal_token)
    find_tenant(tenant_code)
    LLM_KEY_OVERRIDES[tenant_code] = LlmKeyConfig(encrypted_key=None, updated_at=now_utc())
    return ok(None)


def write_audit_log(
    tenant_code: str, body: dict[str, Any], x_internal_token: Annotated[str | None, Header()] = None
) -> JSONResponse:
    """Ghi một dòng nhật ký hoạt động của doanh nghiệp — vai org-service; chỉ nhận hai loại thao tác về khoá riêng."""
    require_internal_token(x_internal_token)
    find_tenant(tenant_code)
    try:
        entry = AuditLogEntry.model_validate(body)
    except ValidationError as error:
        raise StubError(400, "MSG-58") from error
    AUDIT_LOGS.append((tenant_code, entry))
    return JSONResponse(status_code=201, content=ok({"id": len(AUDIT_LOGS)}))


def form_catalog_entry(form_id: int, authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Cấu trúc một mẫu đơn đang dùng của doanh nghiệp người gọi — vai ticket-service."""
    tenant, _viewer = _ticket_viewer(authorization)
    structure = form_structure(tenant, form_id)
    if structure is None:
        raise StubError(404, "MSG-32")
    return ok(structure)


def directory(
    department_ids: Annotated[list[int] | None, Query(alias="departmentIds")] = None,
    role_ids: Annotated[list[int] | None, Query(alias="roleIds")] = None,
    user_ids: Annotated[list[int] | None, Query(alias="userIds")] = None,
    authorization: Annotated[str | None, Header()] = None,
    x_internal_token: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    """Tên đơn vị, vai trò, người dùng theo id trong doanh nghiệp của người gọi — vai org-service."""
    require_internal_token(x_internal_token)
    tenant_code, _user_id = read_user_token(authorization)
    id_lists = (department_ids or [], role_ids or [], user_ids or [])
    if any(len(ids) > MAX_DIRECTORY_IDS for ids in id_lists):
        raise StubError(400, "MSG-58")
    result = build_directory(load_seed(), find_tenant(tenant_code), *id_lists)
    return ok(result.model_dump(mode="json"))


def ticket_attachments(
    authorization: Annotated[str | None, Header()] = None,
    x_internal_token: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    """Tổng dung lượng tệp đính kèm đơn của doanh nghiệp người gọi — vai ticket-service."""
    require_internal_token(x_internal_token)
    tenant_code, _user_id = read_user_token(authorization)
    return ok({"totalBytes": find_tenant(tenant_code).ticket_attachment_bytes})


def _ticket_viewer(authorization: str | None) -> tuple[SeedTenant, Viewer]:
    """Doanh nghiệp và phạm vi xem đơn của người trong mã thông báo — API đơn công khai không cần mã nội bộ."""
    tenant_code, user_id = read_user_token(authorization)
    tenant = find_tenant(tenant_code)
    viewer = viewer_of(load_seed(), tenant, user_id)
    if viewer is None:
        raise StubError(401, "MSG-16")
    return tenant, viewer


def _ticket_list_route(which: TicketList) -> Callable[..., dict[str, Any]]:
    """Điểm cuối của một danh sách đơn — vai ticket-service."""

    def handler(
        q: Annotated[str | None, Query(max_length=100)] = None,
        status: Annotated[list[str] | None, Query()] = None,
        page: Annotated[int, Query(ge=0)] = 0,
        size: Annotated[int, Query(ge=1)] = DEFAULT_PAGE_SIZE,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, Any]:
        tenant, viewer = _ticket_viewer(authorization)
        query = ListQuery(q=q, statuses=status or [], page=page, size=size)
        try:
            rows, meta = list_tickets(tenant, viewer, which, query, now_utc())
        except TicketAccessError as error:
            raise StubError(403, "MSG-30") from error
        return ok(rows, meta)

    handler.__doc__ = f"Danh sách đơn `{which.value}` của người trong mã thông báo — vai ticket-service."
    return handler


def ticket_detail(ticket_id: int, authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Chi tiết một đơn người gọi được xem; ngoài phạm vi trả 404 như đơn không tồn tại — vai ticket-service."""
    tenant, viewer = _ticket_viewer(authorization)
    ticket = find_visible(tenant, viewer, ticket_id)
    if ticket is None:
        raise StubError(404, "MSG-32")
    return ok(detail(tenant, ticket, now_utc()))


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
        description="Thay platform-service, org-service, ticket-service lúc dev. Trả đúng khuôn JSON đã thống nhất.",
    )
    app.add_api_route(
        "/internal/tenants/{tenant_code}/runtime", tenant_runtime, methods=["GET"], tags=["platform-service"]
    )
    app.add_api_route("/internal/tenants", ai_tenants, methods=["GET"], tags=["platform-service"])
    app.add_api_route(
        "/internal/tenants/{tenant_code}/usage/knowledge-chunks",
        set_knowledge_chunks,
        methods=["PUT"],
        tags=["platform-service"],
    )
    app.add_api_route("/internal/tenants/{tenant_code}/usage", tenant_usage, methods=["GET"], tags=["platform-service"])
    app.add_api_route(
        "/internal/tenants/{tenant_code}/usage/ai-calls/reserve",
        reserve_ai_call,
        methods=["POST"],
        tags=["platform-service"],
    )
    app.add_api_route(
        "/internal/tenants/{tenant_code}/usage/ai-calls/release",
        release_ai_call,
        methods=["POST"],
        tags=["platform-service"],
    )
    llm_key_path = "/internal/tenants/{tenant_code}/settings/llm-key"
    app.add_api_route(llm_key_path, llm_key, methods=["GET"], tags=["org-service"])
    app.add_api_route(llm_key_path, save_llm_key, methods=["PUT"], tags=["org-service"])
    app.add_api_route(llm_key_path, delete_llm_key, methods=["DELETE"], tags=["org-service"])
    app.add_api_route(
        "/internal/tenants/{tenant_code}/audit-logs", write_audit_log, methods=["POST"], tags=["org-service"]
    )
    app.add_api_route("/internal/users/me/access-profile", access_profile, methods=["GET"], tags=["org-service"])
    app.add_api_route("/internal/directory", directory, methods=["GET"], tags=["org-service"])
    app.add_api_route(
        "/internal/storage/ticket-attachments", ticket_attachments, methods=["GET"], tags=["ticket-service"]
    )
    ticket_paths = {
        TicketList.ALL: TICKET_API_PREFIX,
        TicketList.MINE: f"{TICKET_API_PREFIX}/mine",
        TicketList.ASSIGNED: f"{TICKET_API_PREFIX}/assigned",
        TicketList.RELATED: f"{TICKET_API_PREFIX}/related",
        TicketList.DEPARTMENT: f"{TICKET_API_PREFIX}/department",
    }
    app.add_api_route(
        f"{TICKET_API_PREFIX}/form-catalog/{{form_id}}", form_catalog_entry, methods=["GET"], tags=["ticket-service"]
    )
    for which, path in ticket_paths.items():
        app.add_api_route(path, _ticket_list_route(which), methods=["GET"], tags=["ticket-service"])
    app.add_api_route(f"{TICKET_API_PREFIX}/{{ticket_id}}", ticket_detail, methods=["GET"], tags=["ticket-service"])
    app.include_router(fe_gateway.router)
    app.add_exception_handler(fe_gateway.GatewayError, fe_gateway.handle_gateway_error)
    app.add_exception_handler(StubError, handle_stub_error)
    app.add_exception_handler(StarletteHTTPException, handle_not_found)
    return app
