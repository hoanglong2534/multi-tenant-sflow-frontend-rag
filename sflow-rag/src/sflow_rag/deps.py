"""Dependency của FastAPI cấp cho mỗi yêu cầu: người gọi, doanh nghiệp, hồ sơ quyền, kết nối CSDL, kiểm quyền.

Thứ tự kiểm trên mỗi yêu cầu: mã thông báo → doanh nghiệp còn được phục vụ → gói có trợ lý → tài khoản còn hoạt
động → quyền. Mọi thứ của một yêu cầu đi theo tham số, không qua biến toàn cục — hai yêu cầu của hai doanh nghiệp
chạy song song không thể dùng lẫn của nhau.
"""

import hmac
from collections.abc import Callable, Iterator
from typing import Annotated

from fastapi import Depends, Header, Request

from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.clock import today_in_vietnam
from sflow_rag.common.errors import forbidden
from sflow_rag.common.messages import Language, pick_language
from sflow_rag.context import AppContext
from sflow_rag.security.guards import check_account, require_any_permission
from sflow_rag.security.jwt import Caller, caller_from_header
from sflow_rag.security.permissions import KNOWLEDGE_MANAGE, KNOWLEDGE_QUERY
from sflow_rag.tenancy.pools import TenantConnection
from sflow_rag.tenancy.registry import check_serving, require_assistant_module


def get_context(request: Request) -> AppContext:
    """Thành phần dùng chung đã gắn vào ứng dụng lúc khởi động."""
    context: AppContext = request.app.state.context
    return context


def get_language(accept_language: Annotated[str | None, Header()] = None) -> Language:
    """Ngôn ngữ của người gọi."""
    return pick_language(accept_language)


def get_client_ip(request: Request, x_forwarded_for: Annotated[str | None, Header()] = None) -> str | None:
    """Địa chỉ IP của người gọi để ghi nhật ký hoạt động: địa chỉ đầu tiên của `X-Forwarded-For` do cổng vào gắn,
    không có thì địa chỉ kết nối trực tiếp."""
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip() or None
    return request.client.host if request.client is not None else None


ContextDep = Annotated[AppContext, Depends(get_context)]
LanguageDep = Annotated[Language, Depends(get_language)]
ClientIpDep = Annotated[str | None, Depends(get_client_ip)]


def get_caller(request: Request, context: ContextDep, authorization: Annotated[str | None, Header()] = None) -> Caller:
    """Người gọi đọc từ mã thông báo; ghi mã doanh nghiệp vào yêu cầu để nhật ký lỗi biết doanh nghiệp nào."""
    caller = caller_from_header(authorization, context.settings.jwt_key)
    request.state.tenant_code = caller.tenant_code
    return caller


CallerDep = Annotated[Caller, Depends(get_caller)]


def get_call_context(
    caller: CallerDep, language: LanguageDep, x_request_id: Annotated[str | None, Header()] = None
) -> CallContext:
    """Thông tin chuyển tiếp sang service khác khi gọi thay mặt người hỏi."""
    return CallContext(user_token=caller.token, language=language.value, request_id=x_request_id)


CallContextDep = Annotated[CallContext, Depends(get_call_context)]


def get_tenant(caller: CallerDep, context: ContextDep, call: CallContextDep, language: LanguageDep) -> TenantRuntime:
    """Doanh nghiệp của người gọi — phải đang được phục vụ và gói có bật trợ lý."""
    runtime = context.registry.get(caller.tenant_code, call)
    check_serving(runtime, today_in_vietnam())
    require_assistant_module(runtime, language)
    return runtime


TenantDep = Annotated[TenantRuntime, Depends(get_tenant)]


def get_profile(_tenant: TenantDep, caller: CallerDep, context: ContextDep, call: CallContextDep) -> AccessProfile:
    """Hồ sơ quyền của người gọi; tài khoản bị khoá, ngừng, phải đổi mật khẩu thì dừng ở đây."""
    profile = context.profiles.get(caller, call)
    check_account(profile)
    return profile


ProfileDep = Annotated[AccessProfile, Depends(get_profile)]


def get_tenant_connection(tenant: TenantDep, context: ContextDep) -> Iterator[TenantConnection]:
    """Kết nối tới CSDL của doanh nghiệp người gọi; trả về bể khi xong yêu cầu, kể cả khi lỗi."""
    with context.pools.connection(tenant) as connection:
        yield connection


TenantConnectionDep = Annotated[TenantConnection, Depends(get_tenant_connection)]


def require_internal_token(context: ContextDep, x_internal_token: Annotated[str | None, Header()] = None) -> None:
    """Đường `/internal/**` chỉ nhận lời gọi mang đúng mã xác thực nội bộ; thiếu hay sai → 403, không nói lý do. So
    bằng phép so thời gian hằng để không đoán được mã qua thời gian phản hồi."""
    expected = context.settings.sflow_internal_token.get_secret_value()
    if x_internal_token is None or not hmac.compare_digest(x_internal_token.encode(), expected.encode()):
        raise forbidden()


def get_internal_tenant(
    _token: Annotated[None, Depends(require_internal_token)],
    caller: CallerDep,
    context: ContextDep,
    call: CallContextDep,
) -> TenantRuntime:
    """Doanh nghiệp của mã thông báo mà service Java chuyển tiếp — phải đang được phục vụ. Không đòi gói có trợ lý: dữ
    liệu cũ vẫn phải xuất, ẩn danh được khi gói đã tắt trợ lý."""
    runtime = context.registry.get(caller.tenant_code, call)
    check_serving(runtime, today_in_vietnam())
    return runtime


InternalTenantDep = Annotated[TenantRuntime, Depends(get_internal_tenant)]


def require_permission(*permissions: str) -> Callable[..., AccessProfile]:
    """Tạo dependency đòi ít nhất một quyền trong danh sách, ví dụ `Depends(require_permission("KNOWLEDGE_MANAGE"))`."""

    def check(profile: ProfileDep, language: LanguageDep) -> AccessProfile:
        require_any_permission(profile, permissions, language)
        return profile

    return check


ManagerDep = Annotated[AccessProfile, Depends(require_permission(KNOWLEDGE_MANAGE))]
"""Người gọi có quyền quản lý kho tri thức."""

ReaderDep = Annotated[AccessProfile, Depends(require_permission(KNOWLEDGE_MANAGE, KNOWLEDGE_QUERY))]
"""Người gọi đọc được kho tri thức: quản lý kho hoặc được hỏi trợ lý."""

AskerDep = Annotated[AccessProfile, Depends(require_permission(KNOWLEDGE_QUERY))]
"""Người gọi được hỏi trợ lý ảo."""
