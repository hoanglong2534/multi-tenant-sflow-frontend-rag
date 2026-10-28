"""Kiểm khung ứng dụng: điểm kiểm tra sức khoẻ, trang Swagger có nút dán mã thông báo."""

from fastapi.testclient import TestClient

from sflow_rag.main import BEARER_SCHEME, create_app


def test_diem_kiem_tra_suc_khoe_tra_up() -> None:
    """Bộ thăm dò của cụm gọi `/health` và nhận `UP`."""
    client = TestClient(create_app())
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "UP"}


def test_trang_swagger_mo_duoc_va_co_cach_xac_thuc_bearer() -> None:
    """Swagger mở được ở `/docs`; đặc tả OpenAPI khai xác thực Bearer nên có nút Authorize."""
    client = TestClient(create_app())
    assert client.get("/docs").status_code == 200
    schema = client.get("/openapi.json").json()
    assert schema["components"]["securitySchemes"][BEARER_SCHEME]["scheme"] == "bearer"
    assert schema["security"] == [{BEARER_SCHEME: []}]
