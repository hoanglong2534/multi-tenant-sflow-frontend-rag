"""Trần ngày toàn nền tảng cho khoá mô hình của nền tảng: đếm mọi lượt gọi (nhúng câu hỏi, trả lời) của mọi doanh
nghiệp dùng khoá nền tảng, chung mọi bản sao rag-service, trên Redis.

Khoá `rag:daily:<yyyy-MM-dd>` theo ngày giờ Việt Nam, hết hạn sau 0 giờ hôm sau. Redis không dùng được thì không chặn —
lỗi quá hạn mức của dịch vụ khi đó vẫn được xử lý như lỗi tạm thời.
"""

from collections.abc import Callable
from datetime import datetime, time, timedelta

from sflow_rag.common.cache import Cache
from sflow_rag.common.clock import VIETNAM_TIME, now_utc

EXPIRY_MARGIN_SECONDS = 3600
"""Khoá đếm sống thêm một giờ sau nửa đêm, để lượt gọi sát nửa đêm vẫn đếm vào đúng ngày."""

CALLS_PER_QUESTION = 2
"""Một câu hỏi tốn ít nhất hai lượt gọi dịch vụ: nhúng câu hỏi và trả lời — còn chừng này chỗ mới nhận câu hỏi."""


class DailyCallCap:
    """Đếm và chặn lượt gọi mô hình bằng khoá nền tảng trong một ngày."""

    def __init__(self, cache: Cache, cap: int, clock: Callable[[], datetime] = now_utc) -> None:
        """`clock` chỉ để kiểm thử đổi giờ; chạy thật để mặc định."""
        self._cache = cache
        self._cap = cap
        self._clock = clock

    def has_room(self, calls: int) -> bool:
        """Hôm nay còn đủ chỗ cho chừng này lượt gọi không."""
        stored = self._cache.get(self._key())
        used = int(stored) if stored is not None and stored.isdigit() else 0
        return used + calls <= self._cap

    def count_call(self) -> None:
        """Đếm một lượt gọi vừa thực hiện — kể cả lượt lỗi, vì dịch vụ vẫn tính."""
        self._cache.increment(self._key(), self._seconds_to_expiry())

    def question_blocked(self) -> bool:
        """Hôm nay nền tảng đã hết chỗ cho một câu hỏi mới chưa."""
        return not self.has_room(CALLS_PER_QUESTION)

    def reset_at(self) -> datetime:
        """Mốc mở lại: 0 giờ hôm sau theo giờ Việt Nam."""
        today = self._clock().astimezone(VIETNAM_TIME).date()
        return datetime.combine(today + timedelta(days=1), time.min, tzinfo=VIETNAM_TIME)

    def _key(self) -> str:
        return f"daily:{self._clock().astimezone(VIETNAM_TIME).date().isoformat()}"

    def _seconds_to_expiry(self) -> int:
        remaining = self.reset_at() - self._clock()
        return int(remaining.total_seconds()) + EXPIRY_MARGIN_SECONDS
