"""Kiểm phần thuần của script thử ảnh: đọc mã câu báo, ghi bước đạt / trượt, đọc tham số, bước kiểm sức khoẻ."""

import httpx
import pytest

from dev.smoke_image import SmokeReport, check_service_up, error_code, parse_options


def _client(routes: dict[str, httpx.Response]) -> httpx.Client:
    """Client HTTP giả: trả phản hồi theo đường dẫn, đường lạ trả 404."""

    def handle(request: httpx.Request) -> httpx.Response:
        return routes.get(request.url.path, httpx.Response(404))

    return httpx.Client(base_url="http://rag", transport=httpx.MockTransport(handle))


def test_doc_ma_cau_bao_tu_khuon_loi_bon_khoa() -> None:
    """Thân lỗi bốn khoá cho ra mã câu báo; thân không phải JSON hay không có khối lỗi cho ra `None`."""
    failed = httpx.Response(403, json={"success": False, "data": None, "meta": None, "error": {"code": "MSG-31"}})
    assert error_code(failed) == "MSG-31"
    assert error_code(httpx.Response(200, json={"status": "UP"})) is None
    assert error_code(httpx.Response(502, text="<html>Bad Gateway</html>")) is None


def test_bao_cao_ghi_dung_buoc_dat_va_buoc_truot() -> None:
    """Mỗi bước vào đúng danh sách, hàm trả lại điều kiện để bước sau quyết làm tiếp."""
    report = SmokeReport()
    assert report.check(True, "bước một") is True
    assert report.check(False, "bước hai", "chi tiết") is False
    assert report.passed == ["bước một"]
    assert report.failed == ["bước hai"]


def test_tham_so_mac_dinh_khop_du_lieu_mau_va_bo_dau_gach_cuoi() -> None:
    """Không truyền gì thì thử Minh Long, so với Đại Việt và An Phát; địa chỉ bỏ dấu `/` cuối."""
    options = parse_options(["--rag-url", "http://localhost:18086/"])
    assert options.rag_url == "http://localhost:18086"
    assert (options.tenant, options.other_tenant, options.disabled_tenant) == ("minhlong", "daiviet", "anphat")
    assert (options.admin_user, options.asker_user) == (1, 10)


@pytest.mark.parametrize(
    ("health", "expected_up"),
    [
        (httpx.Response(200, json={"status": "UP"}), True),
        (httpx.Response(503, json={"status": "DOWN"}), False),
    ],
)
def test_buoc_suc_khoe_chi_dat_khi_tra_up(health: httpx.Response, expected_up: bool) -> None:
    """Điểm kiểm tra sức khoẻ phải trả đúng `{"status": "UP"}`; Swagger và đặc tả OpenAPI được kiểm cùng lúc."""
    routes = {
        "/health": health,
        "/openapi.json": httpx.Response(200, json={"paths": {"/health": {}}}),
        "/docs": httpx.Response(200, text="<html></html>"),
    }
    report = SmokeReport()
    with _client(routes) as client:
        assert check_service_up(client, report) is expected_up
    assert len(report.passed) == (3 if expected_up else 2)
