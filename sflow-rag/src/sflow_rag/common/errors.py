"""Lỗi nghiệp vụ của rag-service và bộ xử lý lỗi chung — đổi mọi lỗi sang khuôn bốn khoá với đúng mã HTTP.

Mã nào cũng ném `AppError` (hoặc lớp con) kèm mã câu báo; bộ xử lý ở đây chọn ngôn ngữ, điền câu báo, gắn
`Retry-After`. Lỗi không lường trước trả 500 kèm mã tham chiếu 8 ký tự, ghi vết lỗi vào nhật ký kỹ thuật —
không bao giờ trả vết lỗi, tên bảng hay câu truy vấn cho người gọi.
"""

import logging
import secrets
from collections.abc import Sequence
from dataclasses import dataclass, field
from http import HTTPStatus
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from sflow_rag.common.envelope import ApiError, ApiResponse, FieldError
from sflow_rag.common.messages import FIELD_MESSAGES, pick_language, render, render_message

logger = logging.getLogger(__name__)

READ_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
"""Phương thức chỉ đọc — lỗi 500 ở đây báo "Không tải được dữ liệu", còn lại báo "thao tác chưa thực hiện"."""

REFERENCE_BYTES = 4
"""Mã tham chiếu 8 ký tự hệ mười sáu = 4 byte ngẫu nhiên."""

LOCATION_PREFIXES = ("body", "query", "path", "header", "form")
"""Phần đầu của vị trí lỗi do FastAPI ghi — bỏ đi để còn đúng tên trường."""

AUTH_ERROR_CODES = {HTTPStatus.UNAUTHORIZED: "MSG-16", HTTPStatus.FORBIDDEN: "MSG-30"}
"""Mã câu báo khi tầng định tuyến tự trả 401 (phiên hết hạn) hoặc 403 (không có quyền)."""


@dataclass(frozen=True)
class FieldProblem:
    """Lỗi của một ô nhập: tên trường camelCase và khoá câu báo ở bảng câu báo ô nhập."""

    key: str
    message_key: str
    params: dict[str, object] = field(default_factory=dict)


class AppError(Exception):
    """Lỗi có chủ đích, trả về người gọi đúng mã HTTP và mã câu báo."""

    def __init__(
        self,
        status_code: int,
        code: str,
        params: dict[str, object] | None = None,
        *,
        action: str | None = None,
        fields: list[FieldProblem] | None = None,
        retry_after_seconds: int | None = None,
    ) -> None:
        super().__init__(f"{status_code} {code}")
        self.status_code = status_code
        self.code = code
        self.params = params or {}
        self.action = action
        self.fields = fields or []
        self.retry_after_seconds = retry_after_seconds


def bad_request(fields: list[FieldProblem], code: str = "MSG-58") -> AppError:
    """400 — dữ liệu gửi lên sai ở một hay nhiều ô."""
    return AppError(400, code, {"n": len(fields)}, fields=fields)


def field_problems(errors: Sequence[Any]) -> list[FieldProblem]:
    """Đổi danh sách lỗi kiểm dữ liệu của FastAPI / Pydantic thành lỗi từng ô kèm câu báo phù hợp."""
    problems: list[FieldProblem] = []
    for item in errors:
        location = [str(part) for part in item.get("loc", ()) if part not in LOCATION_PREFIXES]
        message_key, params = _field_message(item.get("type"), item.get("ctx") or {})
        problems.append(FieldProblem(key=".".join(location) or "body", message_key=message_key, params=params))
    return problems


def _field_message(error_type: str | None, context: dict[str, Any]) -> tuple[str, dict[str, object]]:
    if error_type == "missing":
        return "required", {}
    if error_type == "string_too_short":
        return "min_length", {"min": context.get("min_length")}
    if error_type == "string_too_long":
        return "max_length", {"max": context.get("max_length")}
    return "invalid", {}


def unauthorized() -> AppError:
    """401 — thiếu mã thông báo, sai chữ ký hoặc hết hạn."""
    return AppError(401, "MSG-16")


def forbidden(code: str = "MSG-30", params: dict[str, object] | None = None) -> AppError:
    """403 — thiếu quyền, sai phạm vi, mô-đun ngoài gói, tài khoản hay doanh nghiệp bị khoá."""
    return AppError(403, code, params)


def not_found() -> AppError:
    """404 — không có, hoặc có nhưng người gọi không được xem; cố ý không phân biệt hai trường hợp."""
    return AppError(404, "MSG-32")


def new_reference() -> str:
    """Mã tham chiếu 8 ký tự in hoa, ghi cả trong phản hồi lẫn nhật ký kỹ thuật để đối chiếu."""
    return secrets.token_hex(REFERENCE_BYTES).upper()


def _response(request: Request, error: AppError, reference: str | None = None) -> JSONResponse:
    language = pick_language(request.headers.get("accept-language"))
    params = {**error.params, "ma": reference} if reference is not None else error.params
    api_error = ApiError(
        code=error.code,
        message=render_message(error.code, language, params),
        action=error.action,
        fields=[
            FieldError(key=problem.key, message=render(FIELD_MESSAGES, problem.message_key, language, problem.params))
            for problem in error.fields
        ],
        reference=reference,
    )
    headers = {}
    if error.retry_after_seconds is not None:
        headers["Retry-After"] = str(error.retry_after_seconds)
    body = ApiResponse(success=False, error=api_error).model_dump(mode="json")
    return JSONResponse(status_code=error.status_code, content=body, headers=headers)


def error_response(request: Request, error: AppError) -> JSONResponse:
    """Phản hồi khuôn bốn khoá cho một lỗi có chủ đích — cho lớp chặn đứng ngoài bộ xử lý lỗi của FastAPI dùng."""
    return _response(request, error)


def server_error_response(request: Request, reference: str) -> JSONResponse:
    """500 với câu báo theo thao tác đọc hay ghi, kèm mã tham chiếu."""
    code = "MSG-50" if request.method in READ_METHODS else "MSG-59"
    return _response(request, AppError(500, code), reference)


async def handle_app_error(request: Request, error: Exception) -> JSONResponse:
    """Lỗi có chủ đích."""
    assert isinstance(error, AppError)  # noqa: S101  # FastAPI chỉ gọi hàm này với đúng loại lỗi đã đăng ký
    return _response(request, error)


async def handle_validation_error(request: Request, error: Exception) -> JSONResponse:
    """Tham số, thân yêu cầu sai kiểu hay thiếu → 400 kèm từng ô lỗi."""
    assert isinstance(error, RequestValidationError)  # noqa: S101  # như trên
    return _response(request, bad_request(field_problems(error.errors())))


async def handle_http_error(request: Request, error: Exception) -> JSONResponse:
    """Lỗi do tầng định tuyến tự trả: 401, 403 giữ nguyên mã kèm câu báo tương ứng; 400 khi không đọc được thân yêu
    cầu; mọi lỗi khác (đường dẫn không có, sai phương thức) → 404 theo khuôn bốn khoá."""
    status_code = error.status_code if isinstance(error, StarletteHTTPException) else HTTPStatus.NOT_FOUND
    code = AUTH_ERROR_CODES.get(HTTPStatus(status_code))
    if code is not None:
        return _response(request, AppError(status_code, code))
    if status_code == HTTPStatus.BAD_REQUEST:
        return _unreadable_body_response(request, error)
    return _response(request, not_found())


def _unreadable_body_response(request: Request, error: Exception) -> JSONResponse:
    """FastAPI không đọc được thân yêu cầu. Lỗi ghi tệp tạm (thư mục tạm hết chỗ khi nhiều tệp lớn tải lên cùng lúc)
    là lỗi máy chủ → 500 kèm mã tham chiếu; còn lại là thân gửi lên hỏng → 400."""
    cause = error.__cause__
    if isinstance(cause, OSError):
        reference = new_reference()
        logger.error(
            "Không đọc được thân yêu cầu %s %s · tham chiếu %s · %s",
            request.method,
            request.url.path,
            reference,
            cause,
        )
        return server_error_response(request, reference)
    return _response(request, bad_request([FieldProblem(key="body", message_key="invalid")]))


async def handle_unexpected_error(request: Request, error: Exception) -> JSONResponse:
    """Lỗi không lường trước: ghi vết lỗi kèm mã tham chiếu và doanh nghiệp, trả 500 không lộ chi tiết."""
    reference = new_reference()
    tenant_code = getattr(request.state, "tenant_code", None)
    logger.exception(
        "Lỗi không lường trước %s %s · tham chiếu %s · doanh nghiệp %s",
        request.method,
        request.url.path,
        reference,
        tenant_code,
    )
    return server_error_response(request, reference)


def install_error_handlers(app: FastAPI) -> None:
    """Gắn các bộ xử lý lỗi vào ứng dụng."""
    app.add_exception_handler(AppError, handle_app_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
    app.add_exception_handler(StarletteHTTPException, handle_http_error)
    app.add_exception_handler(Exception, handle_unexpected_error)
