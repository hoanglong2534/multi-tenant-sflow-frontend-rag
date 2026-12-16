"""Giao diện mô hình trả lời câu hỏi: một lượt gọi nhận hướng dẫn hệ thống, các tin nhắn trước đó, lời nhắc của lượt
này và (tuỳ chọn) các hàm được phép gọi; trả câu trả lời hoặc yêu cầu gọi hàm, kèm số token. Lỗi dùng chung hai loại
của bộ nhúng — tạm thời và vĩnh viễn."""

from collections.abc import Sequence
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any, Protocol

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
class FunctionSpec:
    """Khai báo một hàm mô hình được phép yêu cầu gọi."""

    name: str
    """Tên hàm."""
    description: str
    """Mô tả cho mô hình biết khi nào dùng hàm."""
    parameters: dict[str, Any]
    """Lược đồ JSON của tham số."""


@dataclass(frozen=True)
class FunctionCall:
    """Một yêu cầu gọi hàm của mô hình."""

    name: str
    """Tên hàm mô hình muốn gọi — có thể không nằm trong danh sách đã khai báo, phía gọi phải kiểm."""
    arguments: dict[str, Any]
    """Tham số mô hình điền — chưa kiểm."""
    call_id: str | None = None
    """Mã lần gọi do dịch vụ cấp, gửi lại cùng kết quả; `None` khi dịch vụ không cấp."""
    signature: bytes | None = None
    """Chữ ký suy nghĩ đi kèm yêu cầu — một số mô hình bắt gửi lại nguyên văn ở lượt sau."""


@dataclass(frozen=True)
class FunctionRound:
    """Một vòng gọi hàm đã xong: các yêu cầu của mô hình và kết quả máy chủ trả, theo cùng thứ tự."""

    calls: tuple[FunctionCall, ...]
    """Các yêu cầu gọi hàm của vòng."""
    results: tuple[dict[str, Any], ...]
    """Kết quả của từng yêu cầu, cùng thứ tự với `calls`."""


@dataclass(frozen=True)
class FunctionOptions:
    """Các hàm mô hình được dùng trong một lượt và các vòng gọi hàm đã xong trước lượt này."""

    specs: Sequence[FunctionSpec]
    """Các hàm đã khai báo."""
    rounds: Sequence[FunctionRound] = ()
    """Các vòng gọi hàm trước, theo thứ tự."""
    allow_calls: bool = True
    """`False` buộc mô hình trả lời bằng chữ — dùng ở lượt cuối khi đã hết số vòng gọi hàm."""


@dataclass(frozen=True)
class ChatReply:
    """Câu trả lời của mô hình."""

    text: str
    """Nội dung trả lời, chưa hậu kiểm; rỗng khi mô hình chỉ yêu cầu gọi hàm."""
    input_tokens: int
    """Số token đầu vào — dịch vụ không báo thì là số ước theo ký tự."""
    output_tokens: int
    """Số token đầu ra, kể cả token suy nghĩ nếu dịch vụ báo."""
    function_calls: tuple[FunctionCall, ...] = field(default=())
    """Các hàm mô hình yêu cầu gọi; rỗng khi mô hình đã trả lời bằng chữ."""


class ChatProvider(Protocol):
    """Mô hình trả lời. Bản thật gọi Gemini; bản giả dựng câu trả lời tất định từ đoạn tài liệu được cấp."""

    @property
    def model_id(self) -> str:
        """Tên mô hình trả lời, ghi vào nhật ký mức dùng."""
        ...

    def answer(
        self,
        system: str,
        history: list[ChatTurn],
        prompt: str,
        functions: FunctionOptions | None = None,
        *,
        deadline: float | None = None,
    ) -> ChatReply:
        """Một lượt trả lời; có `functions` thì mô hình được yêu cầu gọi hàm thay vì trả lời ngay. `deadline` là mốc
        `time.monotonic()` phải xong trước (cả các lần thử lại); `None` = chỉ theo thời gian chờ của từng lần gọi.

        Raises:
            LlmTemporaryError: quá tốc độ, lỗi phía dịch vụ, hết thời gian chờ.
            LlmPermanentError: dịch vụ từ chối yêu cầu (khoá sai, yêu cầu sai).
        """
        ...
