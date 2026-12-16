"""Giữ nhịp gọi Gemini trong bộ đánh giá: gói miễn phí cho 15 lượt trả lời và 100 đoạn nhúng mỗi phút, còn bộ đánh giá
hỏi liền 68 câu — không giữ nhịp thì gần như câu nào cũng gặp lỗi 429. Gặp 429 hoặc dịch vụ quá tải (503) thì chờ rồi
gọi lại. Thời gian chờ được cộng dồn để phép đo giây / câu trừ ra — số đo phản ánh hệ thống, không phản ánh hạn mức.

Chỉ dùng ở bộ đánh giá: rag-service thật đã có bộ giới hạn tốc độ nhúng và trần ngày; câu hỏi của người dùng gặp 429
thì báo lỗi ngay, không chờ.
"""

import threading
import time
from collections.abc import Callable

from sflow_rag.llm.chat import ChatProvider, ChatReply, ChatTurn, FunctionOptions
from sflow_rag.llm.embedding import EmbeddingBatch, EmbeddingProvider, LlmTemporaryError

CHAT_PER_MINUTE = 13
"""Lượt trả lời mỗi phút — dưới hạn mức 15 của gói miễn phí để chừa chỗ cho phép đo khác chạy cùng phút."""

EMBED_TEXTS_PER_MINUTE = 85
"""Đoạn nhúng mỗi phút — dưới hạn mức 100 (mỗi đoạn tính một lượt)."""

MAX_RETRIES = 8
"""Số lần gọi lại tối đa sau lỗi tạm thời."""

RATE_LIMITED_WAIT_SECONDS = 30.0
"""Chờ sau lỗi 429 — Gemini thường báo chờ 15–50 giây."""

OVERLOADED_WAIT_SECONDS = 5.0
"""Chờ sau lỗi quá tải hay hết thời gian chờ."""

_waited = 0.0
_waited_lock = threading.Lock()


def total_wait_seconds() -> float:
    """Tổng số giây đã chờ để giữ nhịp từ đầu lần chạy."""
    with _waited_lock:
        return _waited


def _sleep(seconds: float) -> None:
    global _waited
    if seconds <= 0:
        return
    time.sleep(seconds)
    with _waited_lock:
        _waited += seconds


class _MinuteBudget:
    """Ngân sách theo cửa sổ 60 giây trượt: chờ tới khi tiêu thêm `units` không vượt `per_minute`."""

    def __init__(self, per_minute: int) -> None:
        self._per_minute = per_minute
        self._spent: list[tuple[float, int]] = []
        self._lock = threading.Lock()

    def take(self, units: int) -> None:
        wanted = min(units, self._per_minute)
        while True:
            with self._lock:
                now = time.monotonic()
                self._spent = [(at, used) for at, used in self._spent if now - at < 60]
                if sum(used for _, used in self._spent) + wanted <= self._per_minute:
                    self._spent.append((now, wanted))
                    return
                wait = 60 - (now - self._spent[0][0]) + 0.1
            _sleep(wait)


def _with_retries[T](call: Callable[[], T]) -> T:
    """Gọi; lỗi tạm thời thì chờ rồi gọi lại, tối đa `MAX_RETRIES` lần."""
    for attempt in range(MAX_RETRIES + 1):
        try:
            return call()
        except LlmTemporaryError as error:
            if attempt == MAX_RETRIES:
                raise
            _sleep(RATE_LIMITED_WAIT_SECONDS if error.rate_limited else OVERLOADED_WAIT_SECONDS)
    raise AssertionError("không tới được đây")


class PacedChat:
    """Mô hình trả lời có giữ nhịp và gọi lại khi lỗi tạm thời."""

    def __init__(self, inner: ChatProvider) -> None:
        self._inner = inner
        self._budget = _MinuteBudget(CHAT_PER_MINUTE)

    @property
    def model_id(self) -> str:
        """Tên mô hình bên trong."""
        return self._inner.model_id

    def answer(
        self,
        system: str,
        history: list[ChatTurn],
        prompt: str,
        functions: FunctionOptions | None = None,
        *,
        deadline: float | None = None,
    ) -> ChatReply:
        """Một lượt trả lời của mô hình bên trong, sau khi đủ chỗ trong ngân sách phút."""

        def call() -> ChatReply:
            self._budget.take(1)
            return self._inner.answer(system, history, prompt, functions, deadline=deadline)

        return _with_retries(call)


class PacedEmbedder:
    """Bộ nhúng có giữ nhịp theo số đoạn và gọi lại khi lỗi tạm thời."""

    def __init__(self, inner: EmbeddingProvider) -> None:
        self._inner = inner
        self._budget = _MinuteBudget(EMBED_TEXTS_PER_MINUTE)

    @property
    def model_id(self) -> str:
        """Tên mô hình bên trong."""
        return self._inner.model_id

    def embed_documents(self, texts: list[str]) -> EmbeddingBatch:
        """Nhúng một lô đoạn tài liệu."""

        def call() -> EmbeddingBatch:
            self._budget.take(len(texts))
            return self._inner.embed_documents(texts)

        return _with_retries(call)

    def embed_query(self, text: str, *, deadline: float | None = None) -> EmbeddingBatch:
        """Nhúng một câu hỏi."""

        def call() -> EmbeddingBatch:
            self._budget.take(1)
            return self._inner.embed_query(text, deadline=deadline)

        return _with_retries(call)
