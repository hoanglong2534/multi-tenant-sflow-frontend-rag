"""Kiểm bộ gọi HTTP dùng chung: tiêu đề gửi đi, thử lại, đổi lỗi, kiểm phản hồi theo hợp đồng."""

import httpx
import pytest

from sflow_rag.clients.http import (
    CallContext,
    ServiceClient,
    UpstreamContractError,
    UpstreamResponseError,
    UpstreamUnavailableError,
)
from sflow_rag.clients.schemas import TenantPackage

PACKAGE = {
    "packageCode": "ADVANCED",
    "packageName": "Nâng cao",
    "aiEnabled": True,
    "maxAiCallsPerMonth": 500,
    "maxKnowledgeChunks": 5000,
    "storageLimitGb": 5,
}


def _envelope(data: object) -> dict[str, object]:
    return {"success": True, "data": data, "meta": None, "error": None}


def _client(handler: httpx.MockTransport) -> ServiceClient:
    return ServiceClient("platform-service", httpx.Client(base_url="http://platform.test", transport=handler), "bi-mat")


def test_duong_noi_bo_gan_ma_xac_thuc_va_chuyen_tiep_ma_thong_bao_nguoi_hoi() -> None:
    """Gọi `/internal/…` kèm `X-Internal-Token`, mã thông báo của người hỏi, ngôn ngữ và mã tương quan."""
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=_envelope(PACKAGE))

    context = CallContext(user_token="ma-nguoi-hoi", language="en", request_id="req-1")
    _client(httpx.MockTransport(handler)).get_data("/internal/x", TenantPackage, context)
    headers = seen[0].headers
    assert headers["X-Internal-Token"] == "bi-mat"
    assert headers["Authorization"] == "Bearer ma-nguoi-hoi"
    assert headers["Accept-Language"] == "en"
    assert headers["X-Request-Id"] == "req-1"


def test_duong_cong_khai_khong_gan_ma_xac_thuc_noi_bo() -> None:
    """API công khai của service Java chỉ nhận mã thông báo người hỏi — không lộ mã xác thực nội bộ."""
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=_envelope(PACKAGE))

    _client(httpx.MockTransport(handler)).get_data("/api/t/tickets/mine", TenantPackage, CallContext(user_token="t"))
    assert "X-Internal-Token" not in seen[0].headers


def test_get_loi_5xx_mot_lan_thi_thu_lai_va_thanh_cong() -> None:
    """Lần đầu 503, lần hai 200 → trả dữ liệu; đúng 2 lần gọi."""
    calls: list[int] = []

    def handler(_request: httpx.Request) -> httpx.Response:
        calls.append(1)
        return httpx.Response(503) if len(calls) == 1 else httpx.Response(200, json=_envelope(PACKAGE))

    package = _client(httpx.MockTransport(handler)).get_data("/internal/x", TenantPackage, CallContext())
    assert package.package_name == "Nâng cao"
    assert len(calls) == 2


def test_get_loi_mang_hai_lan_thi_bao_khong_goi_duoc_service() -> None:
    """Mất kết nối cả hai lần → lỗi "không gọi được service" nêu tên service."""

    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("từ chối kết nối", request=request)

    with pytest.raises(UpstreamUnavailableError, match="platform-service"):
        _client(httpx.MockTransport(handler)).get_data("/internal/x", TenantPackage, CallContext())


def test_post_khong_thu_lai() -> None:
    """Thao tác ghi lỗi 5xx không gọi lại — gọi hai lần có thể ghi hai lần."""
    calls: list[int] = []

    def handler(_request: httpx.Request) -> httpx.Response:
        calls.append(1)
        return httpx.Response(500)

    with pytest.raises(UpstreamUnavailableError):
        _client(httpx.MockTransport(handler)).send_data("POST", "/internal/x", TenantPackage, CallContext())
    assert len(calls) == 1


def test_loi_4xx_doc_ma_cau_bao_cua_service() -> None:
    """Service trả 404 theo khuôn bốn khoá → lỗi mang mã HTTP và mã câu báo để client từng service xử lý."""

    def handler(_request: httpx.Request) -> httpx.Response:
        body = {"success": False, "data": None, "meta": None, "error": {"code": "MSG-32", "message": "…", "fields": []}}
        return httpx.Response(404, json=body)

    with pytest.raises(UpstreamResponseError) as caught:
        _client(httpx.MockTransport(handler)).get_data("/internal/x", TenantPackage, CallContext())
    assert (caught.value.status_code, caught.value.code) == (404, "MSG-32")


def test_phan_hoi_thieu_truong_bao_lech_hop_dong_neu_ten_truong() -> None:
    """Thiếu `packageName` → lỗi lệch hợp đồng nêu đúng tên trường và tên service."""
    broken = {key: value for key, value in PACKAGE.items() if key != "packageName"}

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=_envelope(broken))

    with pytest.raises(UpstreamContractError, match="packageName") as caught:
        _client(httpx.MockTransport(handler)).get_data("/internal/x", TenantPackage, CallContext())
    assert caught.value.service == "platform-service"


def test_phan_hoi_khong_phai_khuon_bon_khoa_bao_lech_hop_dong() -> None:
    """Service trả JSON lạ hoặc không phải JSON → lỗi lệch hợp đồng."""

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/html"):
            return httpx.Response(200, text="<html>")
        return httpx.Response(200, json={"status": "UP"})

    client = _client(httpx.MockTransport(handler))
    for path in ("/internal/html", "/internal/json"):
        with pytest.raises(UpstreamContractError):
            client.get_data(path, TenantPackage, CallContext())
