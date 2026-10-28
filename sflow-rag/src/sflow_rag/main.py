"""Dựng ứng dụng FastAPI của rag-service: đọc cấu hình, gắn các điểm cuối, cấu hình trang Swagger.

Chạy trên máy: `uv run uvicorn --factory sflow_rag.main:create_app --port 8086` rồi mở http://localhost:8086/docs.
"""

from typing import Any

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

from sflow_rag.config import get_settings

SERVICE_TITLE = "SFLOW rag-service"
SERVICE_VERSION = "0.1.0"
BEARER_SCHEME = "bearerAuth"


def health() -> dict[str, str]:
    """Điểm kiểm tra sức khoẻ cho bộ thăm dò của cụm.

    Trả `{"status": "UP"}` theo định dạng điểm kiểm tra của service Java, không theo khuôn bốn khoá — bên gọi là
    hạ tầng, không phải trình duyệt.
    """
    return {"status": "UP"}


def build_openapi(app: FastAPI) -> dict[str, Any]:
    """Sinh đặc tả OpenAPI kèm cách xác thực Bearer, để Swagger có nút Authorize dán mã thông báo dev."""
    if app.openapi_schema is not None:
        return app.openapi_schema
    schema = get_openapi(title=app.title, version=app.version, description=app.description, routes=app.routes)
    components = schema.setdefault("components", {})
    components.setdefault("securitySchemes", {})[BEARER_SCHEME] = {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
        "description": "Mã thông báo HS256 — lúc dev ký bằng `uv run python -m dev.mint_token <mã tenant> <id>`",
    }
    schema["security"] = [{BEARER_SCHEME: []}]
    app.openapi_schema = schema
    return schema


def create_app() -> FastAPI:
    """Tạo ứng dụng. Đọc cấu hình ngay tại đây nên thiếu biến môi trường là dừng lúc khởi động, không đợi lúc gọi."""
    settings = get_settings()
    app = FastAPI(
        title=SERVICE_TITLE,
        version=SERVICE_VERSION,
        description=f"Kho tri thức và trợ lý hỏi đáp của SFLOW. Môi trường: `{settings.app_env.value}`.",
    )
    app.add_api_route("/health", health, methods=["GET"], tags=["Vận hành"], summary="Kiểm tra sức khoẻ")
    app.openapi = lambda: build_openapi(app)  # type: ignore[method-assign]  # cách FastAPI cho phép thay bộ sinh OpenAPI
    return app
