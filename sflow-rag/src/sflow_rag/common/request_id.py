"""Mã tương quan `X-Request-Id` của mỗi yêu cầu: nhận từ người gọi hoặc tự sinh, trả lại trong phản hồi, gắn vào mọi
dòng nhật ký kỹ thuật ghi trong lúc xử lý yêu cầu đó — để dò một yêu cầu đi qua `rag-service` và các service Java.

Lời gọi sang service khác lấy mã qua tiêu đề yêu cầu (lớp chặn ghi mã vào tiêu đề khi người gọi không gửi), nên mã
chuyển tiếp luôn trùng mã trả về và mã trong nhật ký.
"""

import logging
import re
import uuid
from contextvars import ContextVar

from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from sflow_rag.common.errors import handle_unexpected_error

HEADER_NAME = b"x-request-id"
"""Tên tiêu đề, viết thường như ASGI giữ."""

VALID_REQUEST_ID = re.compile(r"[A-Za-z0-9._:-]{1,128}")
"""Mã nhận từ ngoài chỉ gồm chữ, số và `._:-`, tối đa 128 ký tự — mã khác bị thay để không chèn được gì vào nhật ký."""

NO_REQUEST_ID = "-"
"""Giá trị ghi vào nhật ký khi dòng nhật ký không thuộc yêu cầu nào (bộ chạy nền)."""

current_request_id: ContextVar[str | None] = ContextVar("current_request_id", default=None)
"""Mã của yêu cầu đang xử lý; tự đi theo vào luồng phụ của FastAPI vì `run_in_threadpool` chép ngữ cảnh."""


class RequestIdMiddleware:
    """Gắn mã tương quan cho mọi yêu cầu HTTP, kể cả phản hồi 500 của lỗi chưa xử lý."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request_id = _incoming(scope) or uuid.uuid4().hex
        scope = _with_header(scope, request_id)
        encoded = request_id.encode()
        response_started = False

        async def send_with_id(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
                headers = [(key, value) for key, value in message.get("headers", []) if key.lower() != HEADER_NAME]
                message = {**message, "headers": [*headers, (HEADER_NAME, encoded)]}
            await send(message)

        token = current_request_id.set(request_id)
        try:
            await self.app(scope, receive, send_with_id)
        except Exception as error:
            # Lỗi chưa xử lý vốn được Starlette trả ở lớp ngoài cùng, đi vòng qua lớp này nên phản hồi 500 mất mã tương
            # quan và dòng nhật ký ghi "-". Tự dựng phản hồi 500 ở đây, lúc mã còn trong ngữ cảnh.
            if response_started:
                raise
            response = await handle_unexpected_error(Request(scope), error)
            await response(scope, receive, send_with_id)
        finally:
            current_request_id.reset(token)


class RequestIdLogFilter(logging.Filter):
    """Thêm thuộc tính `request_id` vào mỗi dòng nhật ký để khuôn dòng in được `%(request_id)s`."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = current_request_id.get() or NO_REQUEST_ID
        return True


def _incoming(scope: Scope) -> str | None:
    """Mã người gọi gửi, nếu đúng dạng."""
    for key, value in scope["headers"]:
        if key.lower() == HEADER_NAME:
            text = bytes(value).decode("latin-1")
            return text if VALID_REQUEST_ID.fullmatch(text) else None
    return None


def _with_header(scope: Scope, request_id: str) -> Scope:
    """Bản sao `scope` có đúng một tiêu đề `x-request-id` mang mã đã chọn."""
    headers = [(key, value) for key, value in scope["headers"] if key.lower() != HEADER_NAME]
    return {**scope, "headers": [*headers, (HEADER_NAME, request_id.encode())]}
