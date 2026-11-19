"""Dựng ứng dụng FastAPI của rag-service: đọc cấu hình, dựng thành phần dùng chung, gắn bộ xử lý lỗi, các điểm cuối
và trang Swagger.

Chạy trên máy: `uv run uvicorn --factory sflow_rag.main:create_app --port 8086` rồi mở http://localhost:8086/docs.
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

from sflow_rag.chat import api as chat_api
from sflow_rag.common.errors import install_error_handlers
from sflow_rag.common.request_id import RequestIdLogFilter, RequestIdMiddleware
from sflow_rag.config import AppEnv, get_settings
from sflow_rag.context import AppContext, build_context
from sflow_rag.devtools import retrieve, whoami
from sflow_rag.internal import api as internal_api
from sflow_rag.knowledge import ai_api
from sflow_rag.knowledge import api as knowledge_api
from sflow_rag.knowledge.upload_limit import UploadSizeLimitMiddleware

SERVICE_TITLE = "SFLOW rag-service"
"""Tên service hiện ở trang Swagger."""

SERVICE_VERSION = "0.1.0"
"""Phiên bản hiện ở trang Swagger."""

BEARER_SCHEME = "bearerAuth"
"""Tên cách xác thực bằng mã thông báo trong đặc tả OpenAPI — để Swagger có nút Authorize."""

LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s requestId=%(request_id)s — %(message)s"
"""Khuôn một dòng nhật ký kỹ thuật; `requestId` là mã tương quan của yêu cầu, `-` với việc chạy nền."""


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


def create_app(context: AppContext | None = None) -> FastAPI:
    """Tạo ứng dụng. Đọc cấu hình ngay tại đây nên thiếu biến môi trường là dừng lúc khởi động, không đợi lúc gọi.

    Kiểm thử truyền `context` dựng sẵn; chạy thật để trống thì dựng từ cấu hình.
    """
    logging.basicConfig(level=logging.INFO, format=LOG_FORMAT)
    for handler in logging.getLogger().handlers:
        handler.addFilter(RequestIdLogFilter())
    settings = get_settings()
    app_context = context or build_context(settings)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        app_context.start_background()
        yield
        app_context.close()

    app = FastAPI(
        title=SERVICE_TITLE,
        version=SERVICE_VERSION,
        description=f"Kho tri thức và trợ lý hỏi đáp của SFLOW. Môi trường: `{settings.app_env.value}`.",
        lifespan=lifespan,
    )
    app.state.context = app_context
    install_error_handlers(app)
    app.add_middleware(UploadSizeLimitMiddleware)
    # Thêm sau cùng nên nằm ngoài cùng: cả câu trả lời của lớp chặn cỡ tệp cũng mang mã tương quan
    app.add_middleware(RequestIdMiddleware)
    app.add_api_route("/health", health, methods=["GET"], tags=["Vận hành"], summary="Kiểm tra sức khoẻ")
    app.include_router(knowledge_api.router)
    app.include_router(chat_api.router)
    app.include_router(ai_api.router)
    app.include_router(internal_api.router)
    if settings.app_env == AppEnv.DEV:
        app.include_router(whoami.router)
        app.include_router(retrieve.router)
    app.openapi = lambda: build_openapi(app)  # type: ignore[method-assign]  # cách FastAPI cho phép thay bộ sinh OpenAPI
    return app
