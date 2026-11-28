"""Khuôn phản hồi bốn khoá `success`, `data`, `meta`, `error` — giống hệt các service Java.

Mọi phản hồi JSON của rag-service và của BE giả lập đều dựng từ các mô hình ở đây, nên hình dạng không lệch.
"""

from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Mô hình có tên trường JSON dạng camelCase, trong Python vẫn viết snake_case."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, serialize_by_alias=True)


class FieldError(CamelModel):
    """Lỗi của một ô nhập."""

    key: str = Field(description="Tên trường của thân yêu cầu, camelCase")
    message: str = Field(description="Câu báo lỗi của ô đó")


class ApiError(CamelModel):
    """Phần `error` của phản hồi lỗi."""

    code: str = Field(description="Mã câu báo, dạng `MSG-<số>`")
    message: str = Field(description="Câu báo đã dịch theo ngôn ngữ người dùng")
    action: str | None = Field(default=None, description="Việc người dùng cần làm — có ở lỗi 422 và 429")
    fields: list[FieldError] = Field(default_factory=list, description="Lỗi từng ô; luôn là mảng, rỗng khi không có")
    reference: str | None = Field(default=None, description="Mã tham chiếu 8 ký tự — chỉ có ở lỗi 500")


class ApiResponse(CamelModel):
    """Phản hồi đủ bốn khoá; khoá không dùng mang giá trị `null`."""

    success: bool = Field(description="`true` khi thao tác thành công")
    data: Any = Field(default=None, description="Dữ liệu trả về")
    meta: Any = Field(default=None, description="Thông tin phân trang hoặc số liệu kèm danh sách")
    error: ApiError | None = Field(default=None, description="Chi tiết lỗi; `null` khi thành công")


def ok(data: Any = None, meta: Any = None) -> dict[str, Any]:
    """Thân phản hồi thành công, sẵn để trả về từ một điểm cuối."""
    return ApiResponse(success=True, data=data, meta=meta).model_dump(mode="json")


def fail(code: str, message: str, *, action: str | None = None, reference: str | None = None) -> dict[str, Any]:
    """Thân phản hồi lỗi với mã câu báo và câu báo đã dịch."""
    error = ApiError(code=code, message=message, action=action, reference=reference)
    return ApiResponse(success=False, error=error).model_dump(mode="json")
