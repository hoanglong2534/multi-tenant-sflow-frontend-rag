"""Bộ giới hạn tốc độ gọi mô hình bằng khoá của nền tảng, đếm chung mọi bản sao rag-service trên Redis.

Đếm theo phút: khoá `rag:rate:<tên>:<phút>` tăng thêm số đơn vị của mỗi lần gọi; vượt mức thì chờ sang phút kế. Với
bộ nhúng, đơn vị là **số đoạn** chứ không phải số lần gọi — Gemini tính mỗi đoạn trong một lô là một lượt (đo bằng khoá
thật: lô 20 đoạn bị chặn khi số đoạn chạm hạn mức phút). Lần xin không được đi trả lại phần đã cộng. Redis không
dùng được thì cho qua — lỗi 429 của dịch vụ khi
đó vẫn được xử lý như lỗi tạm thời.
"""

import time
from collections.abc import Callable

from sflow_rag.common.cache import Cache

SECONDS_PER_MINUTE = 60
"""Độ dài một ô đếm."""

COUNTER_TTL_SECONDS = 120
"""Khoá đếm tự hết hạn sau hai phút."""


class MinuteRateLimiter:
    """Cho phép tối đa `per_minute` đơn vị mỗi phút trên mọi bản sao."""

    def __init__(
        self,
        cache: Cache,
        name: str,
        per_minute: int,
        clock: Callable[[], float] = time.time,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        """`clock`, `sleep` chỉ để kiểm thử chạy nhanh; chạy thật để mặc định."""
        self._cache = cache
        self._name = name
        self._per_minute = per_minute
        self._clock = clock
        self._sleep = sleep

    def acquire(self, units: int = 1) -> None:
        """Chờ tới khi được phép dùng thêm `units` đơn vị (với bộ nhúng: số đoạn của lô sắp gửi)."""
        # Một lô lớn hơn cả hạn mức phút thì tính bằng hạn mức — không thì chờ mãi không bao giờ đủ chỗ
        wanted = min(units, self._per_minute)
        while True:
            now = self._clock()
            minute = int(now // SECONDS_PER_MINUTE)
            key = f"rate:{self._name}:{minute}"
            count = self._cache.increment(key, COUNTER_TTL_SECONDS, wanted)
            if count is None or count <= self._per_minute:
                return
            # Không được đi thì trả lại phần vừa cộng — giữ lại thì lô nhỏ hơn, vừa đủ chỗ, cũng bị bắt chờ oan
            self._cache.increment(key, COUNTER_TTL_SECONDS, -wanted)
            self._sleep((minute + 1) * SECONDS_PER_MINUTE - now)
