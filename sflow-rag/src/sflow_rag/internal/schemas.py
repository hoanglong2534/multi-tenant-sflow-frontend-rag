"""Mô hình phản hồi của các điểm cuối nội bộ — khớp mẫu JSON trong hợp đồng tích hợp với service Java."""

from typing import Any

from pydantic import Field

from sflow_rag.common.envelope import CamelModel


class PersonalDataSection(CamelModel):
    """Một phần của bản xuất dữ liệu cá nhân — thành một trang tính của tệp xlsx phía org-service."""

    key: str = Field(description="Mã phần: `chatSessions` hoặc `chatMessages`")
    title: str = Field(description="Tên phần theo ngôn ngữ của người gọi")
    rows: list[dict[str, Any]] = Field(description="Các dòng, khoá camelCase")


class PersonalData(CamelModel):
    """Dữ liệu cá nhân của một người mà trợ lý đang giữ."""

    module: str = Field(description="Tên mô-đun góp dữ liệu, luôn là `assistant`")
    sections: list[PersonalDataSection] = Field(description="Phiên hỏi đáp, tin nhắn hỏi đáp")


class AnonymizeResult(CamelModel):
    """Kết quả ẩn danh — gọi lại lần hai trả 0, 0."""

    deleted_sessions: int = Field(description="Số phiên hỏi đáp đã xoá")
    deleted_messages: int = Field(description="Số tin nhắn đã xoá theo")


class StorageTotal(CamelModel):
    """Dung lượng tài liệu tri thức của doanh nghiệp."""

    total_bytes: int = Field(description="Tổng kích thước mọi tệp tri thức còn lưu, kể cả tệp đang chờ thay, byte")
