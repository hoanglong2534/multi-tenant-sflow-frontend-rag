"""Lớp chặn cỡ thân yêu cầu tải tệp: từ chối yêu cầu multipart quá trần trước khi Starlette nhận trọn thân và ghi ra
tệp tạm — kể cả khi người gửi chưa đăng nhập, vì thân yêu cầu được đọc trước bước kiểm mã thông báo.

Yêu cầu khai `Content-Length` vượt trần bị trả ngay câu báo "Tệp không hợp lệ…" (cùng mã với tệp quá 20 MB). Yêu cầu
không khai cỡ (gửi từng khúc) thì đếm dần; vượt trần thì dừng đọc và thân yêu cầu bị coi là hỏng.
"""

from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from sflow_rag.common.errors import error_response
from sflow_rag.ingestion.file_check import oversize_error
from sflow_rag.ingestion.limits import MAX_FILE_BYTES

MULTIPART_OVERHEAD_BYTES = 1024 * 1024
"""Phần thân ngoài tệp: ranh giới multipart, ô thông tin tài liệu (tối đa vài KB) — chừa 1 MB cho chắc."""

MAX_UPLOAD_REQUEST_BYTES = MAX_FILE_BYTES + MULTIPART_OVERHEAD_BYTES
"""Trần cỡ một yêu cầu tải tệp: một tệp 20 MB cộng phần thân ngoài tệp."""

UPLOAD_METHODS = frozenset({"POST", "PUT"})
"""Phương thức có thể mang tệp."""

MULTIPART_TYPE = b"multipart/form-data"
"""Đầu tiêu đề `Content-Type` của yêu cầu tải tệp."""


class UploadTooLargeError(Exception):
    """Thân yêu cầu gửi từng khúc đã vượt trần — ném từ bước đọc thân để Starlette dừng đọc."""


class UploadSizeLimitMiddleware:
    """Chặn yêu cầu multipart lớn hơn `max_bytes`; yêu cầu khác đi qua nguyên vẹn."""

    def __init__(self, app: ASGIApp, max_bytes: int = MAX_UPLOAD_REQUEST_BYTES) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if not _is_upload(scope):
            await self.app(scope, receive, send)
            return
        declared = _declared_length(scope)
        if declared is not None and declared > self.max_bytes:
            response = error_response(Request(scope), oversize_error(declared))
            await response(scope, receive, send)
            return
        await self.app(scope, self._counting(receive), send)

    def _counting(self, receive: Receive) -> Receive:
        """Bọc bước đọc thân: cộng dồn số byte, vượt trần thì ném lỗi."""
        received = 0

        async def counted() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise UploadTooLargeError(f"Thân yêu cầu tải tệp vượt {self.max_bytes} byte")
            return message

        return counted


def _is_upload(scope: Scope) -> bool:
    if scope["type"] != "http" or scope["method"] not in UPLOAD_METHODS:
        return False
    content_type = _header(scope, b"content-type") or b""
    return content_type.lower().startswith(MULTIPART_TYPE)


def _declared_length(scope: Scope) -> int | None:
    """Cỡ thân yêu cầu khai ở `Content-Length`; không khai hoặc khai sai dạng thì `None` (đếm dần khi đọc)."""
    raw = _header(scope, b"content-length")
    if raw is None or not raw.isdigit():
        return None
    return int(raw)


def _header(scope: Scope, name: bytes) -> bytes | None:
    for key, value in scope["headers"]:
        if key.lower() == name:
            return bytes(value)
    return None
