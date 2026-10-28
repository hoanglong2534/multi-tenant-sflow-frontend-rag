"""Kiểm chuỗi kiểm của một yêu cầu qua ứng dụng thật nối BE giả lập: mã thông báo → doanh nghiệp → gói → tài khoản
→ quyền. Dùng một điểm cuối thử gắn riêng cho kiểm thử, không cần CSDL."""

from typing import Annotated, Any

import httpx
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from sflow_rag.clients.http import CallContext, ServiceClient
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.cache import MemoryCache
from sflow_rag.common.envelope import ok
from sflow_rag.config import BackendService, get_settings
from sflow_rag.context import AppContext, build_context
from sflow_rag.deps import TenantDep, require_permission
from sflow_rag.main import create_app
from tests.conftest import TEST_INTERNAL_TOKEN
from tests.support import bearer, stub_context

PROBE_PATH = "/test/knowledge-probe"


def _app(context: AppContext) -> FastAPI:
    app = create_app(context)

    @app.get(PROBE_PATH)
    def probe(
        tenant: TenantDep, profile: Annotated[AccessProfile, Depends(require_permission("KNOWLEDGE_MANAGE"))]
    ) -> dict[str, Any]:
        return ok({"tenant": tenant.tenant_code, "user": profile.user_id})

    return app


@pytest.fixture
def client() -> TestClient:
    """Ứng dụng nối BE giả lập trong tiến trình."""
    return TestClient(_app(stub_context()), raise_server_exceptions=False)


def _call(client: TestClient, tenant: str | None, user: int | str) -> tuple[int, str | None, dict[str, Any]]:
    response = client.get(PROBE_PATH, headers=bearer(tenant, user))
    body = response.json()
    code = body["error"]["code"] if body.get("error") else None
    return response.status_code, code, body


def test_quan_tri_minh_long_qua_het_cac_lop_kiem(client: TestClient) -> None:
    """Quản trị doanh nghiệp Minh Long có quyền quản lý kho → 200."""
    status, _code, body = _call(client, "minhlong", 1)
    assert status == 200
    assert body["data"] == {"tenant": "minhlong", "user": 1}


def test_nhan_vien_duoc_gan_vai_tro_bien_tap_cung_qua(client: TestClient) -> None:
    """Nhân viên kế toán có quyền quản lý kho nhờ vai trò gán trực tiếp → 200."""
    assert _call(client, "minhlong", 12)[0] == 200


@pytest.mark.parametrize(
    ("tenant", "user", "expected"),
    [
        ("anphat", 1, (403, "MSG-31")),  # gói Cơ bản không có trợ lý
        ("tamkhoa", 1, (403, "MSG-13")),  # doanh nghiệp tạm khoá
        ("hethan", 1, (403, "MSG-14")),  # đã quá ngày hết hạn
        ("chuamo", 1, (403, "MSG-18")),  # chưa tới ngày hiệu lực
        ("khongco", 1, (401, "MSG-16")),  # mã doanh nghiệp trong mã thông báo không còn tồn tại
        ("minhlong", 13, (403, "MSG-12")),  # tài khoản bị khoá
        ("minhlong", 14, (403, "MSG-30")),  # phải đổi mật khẩu trước
        ("minhlong", 15, (401, "MSG-16")),  # tài khoản đã ngừng
        ("minhlong", 999, (401, "MSG-16")),  # người không còn trong doanh nghiệp
        ("minhlong", 10, (403, "MSG-30")),  # nhân viên không có quyền quản lý kho
        (None, 1, (403, "MSG-30")),  # mã thông báo của quản trị nền tảng
    ],
)
def test_moi_lop_kiem_chan_dung_cau_bao(
    client: TestClient, tenant: str | None, user: int, expected: tuple[int, str]
) -> None:
    """Mỗi ca bị chặn ở đúng lớp và đúng câu báo."""
    status, code, _body = _call(client, tenant, user)
    assert (status, code) == expected


def test_thieu_quyen_noi_ten_quyen_trong_cau_bao(client: TestClient) -> None:
    """Câu báo thiếu quyền nêu "Quản lý tài liệu tri thức" để người dùng biết xin quyền gì."""
    _status, _code, body = _call(client, "minhlong", 10)
    assert "Quản lý tài liệu tri thức" in body["error"]["message"]


def test_thieu_ma_thong_bao_thi_het_phien(client: TestClient) -> None:
    """Không gửi `Authorization` → 401."""
    response = client.get(PROBE_PATH)
    assert (response.status_code, response.json()["error"]["code"]) == (401, "MSG-16")


def test_ho_so_quyen_va_thong_so_doanh_nghiep_duoc_dem(monkeypatch: pytest.MonkeyPatch) -> None:
    """Hai yêu cầu liền nhau của cùng một người chỉ gọi platform-service và org-service một lần mỗi bên."""
    context = stub_context()
    calls: list[str] = []
    original_runtime = context.platform.get_runtime
    original_profile = context.org.get_access_profile

    def counting_runtime(tenant_code: str, call: CallContext) -> TenantRuntime:
        calls.append("runtime")
        return original_runtime(tenant_code, call)

    def counting_profile(call: CallContext) -> AccessProfile:
        calls.append("access-profile")
        return original_profile(call)

    monkeypatch.setattr(context.platform, "get_runtime", counting_runtime)
    monkeypatch.setattr(context.org, "get_access_profile", counting_profile)
    client = TestClient(_app(context))
    for _ in range(2):
        assert client.get(PROBE_PATH, headers=bearer("minhlong", 1)).status_code == 200
    assert calls == ["runtime", "access-profile"]


def test_be_khong_chay_thi_500_khong_tai_duoc_kem_ma_tham_chieu() -> None:
    """Service Java không phản hồi → 500 "Không tải được dữ liệu" kèm mã tham chiếu, không lộ địa chỉ service."""

    def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused http://platform-service:8087", request=request)

    http = httpx.Client(base_url="http://platform-service:8087", transport=httpx.MockTransport(down))
    clients = {service: ServiceClient(service.value, http, TEST_INTERNAL_TOKEN) for service in BackendService}
    client = TestClient(
        _app(build_context(get_settings(), cache=MemoryCache(), service_clients=clients)), raise_server_exceptions=False
    )
    response = client.get(PROBE_PATH, headers=bearer("minhlong", 1))
    body = response.json()
    assert response.status_code == 500
    assert body["error"]["code"] == "MSG-50"
    assert len(body["error"]["reference"]) == 8
    assert "platform-service" not in response.text
