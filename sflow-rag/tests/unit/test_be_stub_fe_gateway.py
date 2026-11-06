"""Kiểm cổng giao diện của BE giả lập: đăng nhập theo tên trong dữ liệu mẫu ra mã thông báo rag-service chấp nhận,
`/me` dựng đúng quyền và mô-đun theo gói, ô chọn phạm vi trả đúng khuôn danh sách, chuyển tiếp báo lỗi rõ khi
rag-service không chạy."""

import jwt
import pytest
from fastapi.testclient import TestClient

from dev.be_stub import fe_gateway
from dev.be_stub.app import create_stub_app
from sflow_rag.config import get_settings

LOGIN = "/api/t/{code}/auth/login"


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_stub_app())


def _login(client: TestClient, code: str, username: str) -> str:
    response = client.post(LOGIN.format(code=code), json={"username": username, "password": "bat-ky"})
    assert response.status_code == 200, response.text
    token = response.json()["data"]["token"]
    assert isinstance(token, str)
    return token


def test_dang_nhap_ra_ma_thong_bao_dung_khoa_cua_rag_service(client: TestClient) -> None:
    """Mã thông báo ký bằng khoá dev, mang đúng doanh nghiệp và người dùng."""
    claims = jwt.decode(_login(client, "minhlong", "nv.ca1"), get_settings().jwt_key, algorithms=["HS256"])
    assert claims["tenant"] == "minhlong"
    assert claims["sub"] == "10"


def test_ten_dang_nhap_khong_co_bi_tu_choi_401(client: TestClient) -> None:
    """Tên không có trong dữ liệu mẫu → 401 như sai mật khẩu."""
    response = client.post(LOGIN.format(code="minhlong"), json={"username": "khong-co", "password": "x"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "MSG-10"


def test_me_tra_quyen_va_tat_tro_ly_theo_goi(client: TestClient) -> None:
    """Minh Long bật trợ lý; An Phát (gói không có trợ lý) tắt; quản trị doanh nghiệp được đánh dấu."""
    admin = client.get("/api/t/me", headers={"Authorization": f"Bearer {_login(client, 'minhlong', 'admin')}"})
    body = admin.json()["data"]
    assert body["isTenantAdmin"] is True
    assert body["modules"]["ai"] is True
    assert "KNOWLEDGE_MANAGE" in body["permissions"]
    anphat = client.get("/api/t/me", headers={"Authorization": f"Bearer {_login(client, 'anphat', 'admin')}"})
    assert anphat.json()["data"]["modules"]["ai"] is False


def test_me_khong_co_ma_thong_bao_bi_401(client: TestClient) -> None:
    """Thiếu mã thông báo → 401 để giao diện về trang đăng nhập."""
    assert client.get("/api/t/me").status_code == 401


def test_o_chon_pham_vi_tra_dung_khuon(client: TestClient) -> None:
    """Cây đơn vị là mảng có `children`; vai trò, chức danh là trang có `meta`."""
    headers = {"Authorization": f"Bearer {_login(client, 'minhlong', 'admin')}"}
    tree = client.get("/api/orgs/departments/tree", headers=headers).json()["data"]
    assert tree[0]["children"]
    roles = client.get("/api/t/roles", headers=headers).json()
    assert isinstance(roles["data"], list)
    assert roles["meta"]["totalElements"] == len(roles["data"])
    positions = client.get("/api/t/positions", headers=headers).json()["data"]
    assert {"id", "positionCode", "positionName", "rankLevel"} <= set(positions[0])


def test_chuyen_tiep_bao_502_khi_rag_service_khong_chay(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """rag-service không chạy → 502 kèm câu nêu địa chỉ, không treo hay lỗi trống."""
    monkeypatch.setattr(fe_gateway, "RAG_URL", "http://127.0.0.1:9")
    response = client.get("/api/t/knowledge/documents")
    assert response.status_code == 502
    assert "127.0.0.1:9" in response.json()["error"]["message"]
