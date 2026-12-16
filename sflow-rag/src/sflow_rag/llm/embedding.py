"""Giao diện bộ nhúng (biến chữ thành véc-tơ) và hai loại lỗi mà bước đánh chỉ mục phân biệt: lỗi tạm thời thì thử
lại sau, lỗi vĩnh viễn thì tệp thất bại luôn."""

from dataclasses import dataclass
from datetime import timedelta
from typing import Protocol

EMBEDDING_DIMENSIONS = 768
"""Số chiều véc-tơ — bằng kiểu cột `VECTOR(768)` trong CSDL; đổi số chiều phải đổi cả cột."""

DAILY_QUOTA_DEFAULT_WAIT = timedelta(hours=1)
"""Dịch vụ báo hết hạn mức ngày mà không hẹn giờ gọi lại thì chờ chừng này rồi thử lại."""

DAILY_QUOTA_MAX_WAIT = timedelta(hours=25)
"""Chờ lâu nhất khi hết hạn mức ngày — hạn mức ngày không thể đóng quá một ngày; số hẹn lớn hơn coi như sai."""


class LlmTemporaryError(Exception):
    """Dịch vụ mô hình tạm không phục vụ được: quá tốc độ, lỗi phía máy chủ, hết thời gian chờ — thử lại sau."""

    def __init__(
        self,
        detail: str,
        *,
        rate_limited: bool = False,
        timed_out: bool = False,
        daily_quota: bool = False,
        retry_after: timedelta | None = None,
    ) -> None:
        super().__init__(detail)
        self.rate_limited = rate_limited
        self.timed_out = timed_out
        self.daily_quota = daily_quota
        """Khoá đã hết hạn mức **ngày** của dịch vụ — thử lại sau vài giây hay vài phút cũng vô ích."""
        self.retry_after = retry_after
        """Khoảng chờ dịch vụ hẹn trước khi gọi lại; `None` khi dịch vụ không nói."""

    def quota_wait(self) -> timedelta:
        """Phải chờ bao lâu khi khoá hết hạn mức ngày: đúng mốc dịch vụ hẹn, không hẹn thì một giờ, tối đa 25 giờ.
        Dùng chung cho chặn câu hỏi mới và hẹn lại việc đánh chỉ mục."""
        return min(self.retry_after or DAILY_QUOTA_DEFAULT_WAIT, DAILY_QUOTA_MAX_WAIT)


class LlmPermanentError(Exception):
    """Dịch vụ mô hình từ chối yêu cầu theo cách thử lại cũng không khác: khoá sai, yêu cầu sai."""


def usage_result_of(error: LlmTemporaryError | LlmPermanentError) -> str:
    """Kết quả ghi nhật ký mức dùng cho một lần gọi lỗi: `RATE_LIMITED`, `TIMEOUT` hoặc `FAILED`."""
    if isinstance(error, LlmTemporaryError) and error.rate_limited:
        return "RATE_LIMITED"
    if isinstance(error, LlmTemporaryError) and error.timed_out:
        return "TIMEOUT"
    return "FAILED"


@dataclass(frozen=True)
class EmbeddingBatch:
    """Kết quả nhúng một lô chữ."""

    vectors: list[list[float]]
    """Mỗi chữ một véc-tơ, cùng thứ tự đầu vào, độ dài 1."""
    input_tokens: int
    """Số token đầu vào — dịch vụ không báo thì là số ước theo ký tự."""


class EmbeddingProvider(Protocol):
    """Bộ nhúng. Bản thật gọi Gemini; bản giả sinh véc-tơ tất định từ chữ."""

    @property
    def model_id(self) -> str:
        """Tên mô hình nhúng, ví dụ `gemini-embedding-2` — ghép vào phiên bản chỉ mục."""
        ...

    def embed_documents(self, texts: list[str]) -> EmbeddingBatch:
        """Nhúng một lô đoạn tài liệu.

        Raises:
            LlmTemporaryError: quá tốc độ, lỗi phía dịch vụ, hết thời gian chờ.
            LlmPermanentError: dịch vụ từ chối yêu cầu.
        """
        ...

    def embed_query(self, text: str, *, deadline: float | None = None) -> EmbeddingBatch:
        """Nhúng một câu hỏi để tìm đoạn gần nhất — loại tác vụ "câu hỏi", khác loại "tài liệu" của đoạn.

        `deadline` là mốc `time.monotonic()` phải xong trước (cả các lần thử lại); `None` = chỉ theo thời gian chờ của
        từng lần gọi.

        Raises:
            LlmTemporaryError: quá tốc độ, lỗi phía dịch vụ, hết thời gian chờ.
            LlmPermanentError: dịch vụ từ chối yêu cầu.
        """
        ...


def index_version(model_id: str, chunker_version: str) -> str:
    """Phiên bản chỉ mục `mô hình@số chiều/bộ chia đoạn`, ví dụ `gemini-embedding-2@768/c1` — đổi một trong ba thì
    mọi tài liệu phải đánh chỉ mục lại."""
    return f"{model_id}@{EMBEDDING_DIMENSIONS}/{chunker_version}"
