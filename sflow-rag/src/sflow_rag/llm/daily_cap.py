"""Trần ngày toàn nền tảng cho khoá mô hình của nền tảng: đếm mọi lượt gọi (nhúng câu hỏi, trả lời) của mọi doanh
nghiệp dùng khoá nền tảng, chung mọi bản sao rag-service, trên Redis.

Khoá `rag:daily:<yyyy-MM-dd>` theo ngày giờ Việt Nam, hết hạn sau 0 giờ hôm sau. Khi chính dịch vụ báo khoá nền tảng
đã hết hạn mức ngày (bộ đếm của mình chưa chạm trần — khoá còn bị nơi khác dùng chung), khoá `rag:daily:blocked-until`
chặn câu hỏi mới tới mốc dịch vụ hẹn. Redis không dùng được thì không chặn — lỗi quá hạn mức của dịch vụ khi đó vẫn được
xử lý như lỗi tạm thời.
"""

from collections.abc import Callable
from datetime import UTC, datetime, time, timedelta

from sflow_rag.common.cache import Cache
from sflow_rag.common.clock import VIETNAM_TIME, now_utc
from sflow_rag.llm.embedding import LlmTemporaryError

EXPIRY_MARGIN_SECONDS = 3600
"""Khoá đếm sống thêm một giờ sau nửa đêm, để lượt gọi sát nửa đêm vẫn đếm vào đúng ngày."""

CALLS_PER_QUESTION = 2
"""Một câu hỏi tốn ít nhất hai lượt gọi dịch vụ: nhúng câu hỏi và trả lời — còn chừng này chỗ mới nhận câu hỏi."""

BLOCKED_KEY = "daily:blocked-until"
"""Khoá Redis giữ mốc mở lại do dịch vụ hẹn (chuỗi ISO 8601 giờ UTC)."""


class DailyCallCap:
    """Đếm và chặn lượt gọi mô hình bằng khoá nền tảng trong một ngày."""

    def __init__(self, cache: Cache, cap: int, clock: Callable[[], datetime] = now_utc) -> None:
        """`clock` chỉ để kiểm thử đổi giờ; chạy thật để mặc định."""
        self._cache = cache
        self._cap = cap
        self._clock = clock

    def try_reserve(self, calls: int) -> bool:
        """Giữ chỗ chừng này lượt gọi của hôm nay; `False` khi không đủ chỗ (không giữ gì).

        Cộng trước rồi mới so, vượt trần thì trả lại — nguyên tử trên Redis, nên hai yêu cầu cùng lúc không cùng lọt
        qua chỗ cuối cùng như cách xem còn chỗ rồi mới đếm. Lượt đã giữ chỗ không đếm lại bằng `count_call`.
        """
        if self._blocked_until() is not None:
            return False
        key = self._key()
        count = self._cache.increment(key, self._seconds_to_expiry(), calls)
        if count is None:
            return True  # Redis không dùng được thì không chặn
        if count > self._cap:
            self._cache.increment(key, self._seconds_to_expiry(), -calls)
            return False
        return True

    def give_back(self, calls: int) -> None:
        """Trả lại số lượt đã giữ chỗ mà không gọi tới."""
        if calls > 0:
            self._cache.increment(self._key(), self._seconds_to_expiry(), -calls)

    def has_room(self, calls: int) -> bool:
        """Hôm nay còn đủ chỗ cho chừng này lượt gọi không — chỉ để hiện số liệu; trước khi gọi thì `try_reserve`."""
        if self._blocked_until() is not None:
            return False
        stored = self._cache.get(self._key())
        used = int(stored) if stored is not None and stored.isdigit() else 0
        return used + calls <= self._cap

    def count_call(self) -> None:
        """Đếm một lượt gọi vừa thực hiện ngoài phần đã giữ chỗ — kể cả lượt lỗi, vì dịch vụ vẫn tính."""
        self._cache.increment(self._key(), self._seconds_to_expiry())

    def question_blocked(self) -> bool:
        """Hôm nay nền tảng đã hết chỗ cho một câu hỏi mới chưa."""
        return not self.has_room(CALLS_PER_QUESTION)

    def reset_at(self) -> datetime:
        """Mốc mở lại theo giờ Việt Nam: mốc dịch vụ hẹn khi đang bị dịch vụ chặn, không thì 0 giờ hôm sau."""
        blocked = self._blocked_until()
        if blocked is not None:
            return blocked.astimezone(VIETNAM_TIME)
        today = self._clock().astimezone(VIETNAM_TIME).date()
        return datetime.combine(today + timedelta(days=1), time.min, tzinfo=VIETNAM_TIME)

    def block_on_daily_quota(self, error: Exception) -> bool:
        """Lỗi dịch vụ báo khoá nền tảng hết hạn mức ngày thì chặn câu hỏi mới tới mốc dịch vụ hẹn (làm tròn lên phút
        để giờ hiện trong câu báo không sớm hơn mốc thật). Trả `True` khi đã chặn; lỗi khác thì không làm gì."""
        if not isinstance(error, LlmTemporaryError) or not error.daily_quota:
            return False
        until = self._clock() + error.quota_wait() + timedelta(seconds=59)
        until = until.replace(second=0, microsecond=0)
        seconds = int((until - self._clock()).total_seconds())
        self._cache.set(BLOCKED_KEY, until.astimezone(UTC).isoformat(), seconds)
        return True

    def _blocked_until(self) -> datetime | None:
        """Mốc mở lại do dịch vụ hẹn, khi mốc đó còn ở phía trước."""
        stored = self._cache.get(BLOCKED_KEY)
        if stored is None:
            return None
        try:
            until = datetime.fromisoformat(stored)
        except ValueError:
            return None
        return until if until > self._clock() else None

    def _key(self) -> str:
        return f"daily:{self._clock().astimezone(VIETNAM_TIME).date().isoformat()}"

    def _seconds_to_expiry(self) -> int:
        today = self._clock().astimezone(VIETNAM_TIME).date()
        midnight = datetime.combine(today + timedelta(days=1), time.min, tzinfo=VIETNAM_TIME)
        remaining = midnight - self._clock()
        return int(remaining.total_seconds()) + EXPIRY_MARGIN_SECONDS
