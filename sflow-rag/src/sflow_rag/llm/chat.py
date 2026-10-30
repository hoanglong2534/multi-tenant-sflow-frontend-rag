"""Giao diện mô hình trả lời câu hỏi: một lượt gọi nhận hướng dẫn hệ thống, các tin nhắn trước đó và lời nhắc của lượt
này, trả câu trả lời kèm số token. Lỗi dùng chung hai loại của bộ nhúng — tạm thời và vĩnh viễn."""

from dataclasses import dataclass
from enum import StrEnum
from typing import Protocol

MAX_OUTPUT_TOKENS = 800
"""Số token tối đa của một câu trả lời."""

DOCUMENT_TAG = "tai_lieu"
"""Tên thẻ bọc mỗi đoạn tài liệu trong lời nhắc: `<tai_lieu id="n">…</tai_lieu>` — `n` là số trích dẫn `[n]`."""


class ChatRole(StrEnum):
    """Bên nói một tin nhắn trong lịch sử gửi cho mô hình."""

    USER = "user"
    MODEL = "model"


@dataclass(frozen=True)
class ChatTurn:
    """Một tin nhắn trước đó của phiên."""

    role: ChatRole
    text: str


@dataclass(frozen=True)
class ChatReply:
    """Câu trả lời của mô hình."""

    text: str
    """Nội dung trả lời, chưa hậu kiểm."""
    input_tokens: int
    """Số token đầu vào — dịch vụ không báo thì là số ước theo ký tự."""
    output_tokens: int
    """Số token đầu ra, kể cả token suy nghĩ nếu dịch vụ báo."""


class ChatProvider(Protocol):
    """Mô hình trả lời. Bản thật gọi Gemini; bản giả dựng câu trả lời tất định từ đoạn tài liệu được cấp."""

    @property
    def model_id(self) -> str:
        """Tên mô hình trả lời, ghi vào nhật ký mức dùng."""
        ...

    def answer(self, system: str, history: list[ChatTurn], prompt: str) -> ChatReply:
        """Một lượt trả lời.

        Raises:
            LlmTemporaryError: quá tốc độ, lỗi phía dịch vụ, hết thời gian chờ.
            LlmPermanentError: dịch vụ từ chối yêu cầu (khoá sai, yêu cầu sai).
        """
        ...
