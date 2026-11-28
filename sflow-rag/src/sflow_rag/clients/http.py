"""Bộ gọi HTTP dùng chung tới service Java: thời hạn chờ, thử lại GET một lần, gắn mã xác thực nội bộ, chuyển tiếp
mã thông báo của người hỏi, đọc khuôn bốn khoá và kiểm phản hồi bằng mô hình Pydantic.

Lỗi được đổi sang ba loại có tên service và đường dẫn để nhật ký chỉ đúng chỗ lệch:
- `UpstreamResponseError` — service trả mã lỗi (401, 403, 404…); client của từng service quyết xử lý tiếp;
- `UpstreamUnavailableError` — mất kết nối, hết thời hạn chờ, lỗi 5xx;
- `UpstreamContractError` — phản hồi không đúng hợp đồng (thiếu trường, sai kiểu).
Hai loại sau bộ xử lý lỗi chung trả 500 kèm mã tham chiếu.
"""

import logging
from dataclasses import dataclass
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

logger = logging.getLogger(__name__)

ModelT = TypeVar("ModelT", bound=BaseModel)

QueryParams = dict[str, str | int | list[str] | list[int]]
"""Tham số truy vấn; danh sách gửi thành tham số lặp `a=1&a=2`."""

CONNECT_TIMEOUT_SECONDS = 2.0
"""Thời hạn mở kết nối tới service khác."""

READ_TIMEOUT_SECONDS = 10.0
"""Thời hạn chờ phản hồi."""

SERVER_ERROR_STATUS = 500
"""Mã HTTP từ đây trở lên là lỗi phía service kia — được thử lại (với GET) rồi báo không gọi được."""

INTERNAL_PREFIX = "/internal/"
"""Đường dẫn nội bộ — chỉ những đường này mới gắn mã xác thực nội bộ."""

READ_ATTEMPTS = 2
"""Số lần gọi một yêu cầu đọc: lần đầu và một lần thử lại. Yêu cầu ghi chỉ gọi một lần."""


@dataclass(frozen=True)
class CallContext:
    """Thông tin của yêu cầu đang phục vụ, chuyển tiếp sang service khác."""

    user_token: str | None = None
    """Mã thông báo của người hỏi, nguyên văn; `None` với việc nền không có người dùng."""
    language: str = "vi"
    """Ngôn ngữ của người hỏi, gửi trong `Accept-Language`."""
    request_id: str | None = None
    """Mã tương quan `X-Request-Id` để dò một yêu cầu xuyên service."""


class UpstreamError(Exception):
    """Lỗi khi gọi một service khác."""

    def __init__(self, service: str, method: str, path: str, detail: str) -> None:
        super().__init__(f"{service} {method} {path}: {detail}")
        self.service = service
        self.method = method
        self.path = path


class UpstreamResponseError(UpstreamError):
    """Service trả mã lỗi 4xx; `code` là mã câu báo đọc được từ khuôn bốn khoá, `None` khi không đọc được."""

    def __init__(self, service: str, method: str, path: str, status_code: int, code: str | None) -> None:
        super().__init__(service, method, path, f"HTTP {status_code} {code or 'không rõ mã'}")
        self.status_code = status_code
        self.code = code


class UpstreamUnavailableError(UpstreamError):
    """Không gọi được service: mất kết nối, hết thời hạn chờ hoặc lỗi 5xx."""


class UpstreamContractError(UpstreamError):
    """Phản hồi lệch khuôn JSON đã thống nhất với service Java."""


def default_timeout() -> httpx.Timeout:
    """Thời hạn chờ mặc định: kết nối 2 giây, đọc 10 giây."""
    return httpx.Timeout(READ_TIMEOUT_SECONDS, connect=CONNECT_TIMEOUT_SECONDS)


class ServiceClient:
    """Gọi một service Java. Tạo một lần lúc khởi động ứng dụng, dùng chung cho mọi yêu cầu (an toàn đa luồng)."""

    def __init__(self, service: str, http: httpx.Client, internal_token: str) -> None:
        self.service = service
        self._http = http
        self._internal_token = internal_token

    @classmethod
    def create(cls, service: str, base_url: str, internal_token: str) -> "ServiceClient":
        """Tạo client có kết nối giữ sẵn tới địa chỉ của service."""
        return cls(service, httpx.Client(base_url=base_url, timeout=default_timeout()), internal_token)

    def close(self) -> None:
        """Đóng các kết nối giữ sẵn."""
        self._http.close()

    def get_data(
        self, path: str, model: type[ModelT], context: CallContext, params: QueryParams | None = None
    ) -> ModelT:
        """GET rồi đọc `data` bằng `model`; lỗi mạng hay 5xx thì thử lại đúng một lần."""
        response = self._send("GET", path, context, params=params, retry=True)
        return self._read_data(response, "GET", path, model)

    def get_list(
        self, path: str, model: type[ModelT], context: CallContext, params: QueryParams | None = None
    ) -> list[ModelT]:
        """GET một danh sách nhỏ trả cả mảng ở `data`."""
        response = self._send("GET", path, context, params=params, retry=True)
        data = self._read_envelope_data(response, "GET", path)
        if not isinstance(data, list):
            raise UpstreamContractError(self.service, "GET", path, "`data` phải là mảng")
        try:
            return [model.model_validate(item) for item in data]
        except ValidationError as error:
            raise UpstreamContractError(self.service, "GET", path, _describe(error)) from error

    def send_data(
        self, method: str, path: str, model: type[ModelT], context: CallContext, body: object | None = None
    ) -> ModelT:
        """POST, PUT hoặc DELETE rồi đọc `data`. Không thử lại — gọi hai lần có thể ghi hai lần."""
        response = self._send(method, path, context, json_body=body, retry=False)
        return self._read_data(response, method, path, model)

    def send(self, method: str, path: str, context: CallContext, body: object | None = None) -> None:
        """POST, PUT hoặc DELETE mà phản hồi không có `data` cần đọc (ví dụ xoá trả `data: null`). Không thử lại."""
        response = self._send(method, path, context, json_body=body, retry=False)
        self._read_envelope_data(response, method, path)

    def _headers(self, path: str, context: CallContext) -> dict[str, str]:
        headers = {"Accept-Language": context.language, "Accept": "application/json"}
        if path.startswith(INTERNAL_PREFIX):
            headers["X-Internal-Token"] = self._internal_token
        if context.user_token is not None:
            headers["Authorization"] = f"Bearer {context.user_token}"
        if context.request_id is not None:
            headers["X-Request-Id"] = context.request_id
        return headers

    def _send(
        self,
        method: str,
        path: str,
        context: CallContext,
        *,
        params: QueryParams | None = None,
        json_body: object | None = None,
        retry: bool,
    ) -> httpx.Response:
        attempts = READ_ATTEMPTS if retry else 1
        last_problem = ""
        for attempt in range(1, attempts + 1):
            try:
                response = self._http.request(
                    method, path, params=params, json=json_body, headers=self._headers(path, context)
                )
            except httpx.HTTPError as error:
                last_problem = f"{type(error).__name__}: {error}"
            else:
                if response.status_code < SERVER_ERROR_STATUS:
                    return response
                last_problem = f"HTTP {response.status_code}"
            logger.warning("Gọi %s %s %s lỗi lần %d: %s", self.service, method, path, attempt, last_problem)
        raise UpstreamUnavailableError(self.service, method, path, last_problem)

    def _read_envelope_data(self, response: httpx.Response, method: str, path: str) -> object:
        try:
            body = response.json()
        except ValueError as error:
            raise UpstreamContractError(self.service, method, path, "phản hồi không phải JSON") from error
        if not isinstance(body, dict) or "success" not in body:
            raise UpstreamContractError(self.service, method, path, "phản hồi thiếu khuôn bốn khoá")
        if response.is_error or body.get("success") is not True:
            raise UpstreamResponseError(self.service, method, path, response.status_code, _error_code(body))
        return body.get("data")

    def _read_data(self, response: httpx.Response, method: str, path: str, model: type[ModelT]) -> ModelT:
        data = self._read_envelope_data(response, method, path)
        try:
            return model.model_validate(data)
        except ValidationError as error:
            raise UpstreamContractError(self.service, method, path, _describe(error)) from error


def _error_code(body: dict[str, object]) -> str | None:
    """Mã câu báo trong phần `error` của phản hồi lỗi; `None` khi service kia không ghi mã."""
    error_part = body.get("error")
    if not isinstance(error_part, dict):
        return None
    code = error_part.get("code")
    return code if isinstance(code, str) else None


def _describe(error: ValidationError) -> str:
    """Tên các trường lệch, ví dụ `datasource.dbName: Field required`."""
    parts = [f"{'.'.join(str(part) for part in item['loc'])}: {item['msg']}" for item in error.errors()]
    return "; ".join(parts)
