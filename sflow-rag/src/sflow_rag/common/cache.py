"""Bộ đệm khoá–giá trị có thời hạn: Redis khi chạy thật, bộ nhớ trong tiến trình khi kiểm thử.

Mọi khoá của rag-service mang tiền tố `rag:`. Redis lỗi thì coi như không có trong đệm và ghi cảnh báo — bộ đệm
chỉ để nhanh, không được làm hỏng yêu cầu.
"""

import logging
import threading
import time
from collections.abc import Callable
from typing import Protocol

import redis
from pydantic import BaseModel

logger = logging.getLogger(__name__)

KEY_PREFIX = "rag:"
"""Tiền tố mọi khoá Redis của rag-service — service khác không dùng tiền tố này."""


class Cache(Protocol):
    """Bộ đệm chuỗi có thời hạn."""

    def get(self, key: str) -> str | None:
        """Giá trị còn hạn của khoá; `None` khi không có hoặc đã hết hạn."""
        ...

    def set(self, key: str, value: str, ttl_seconds: int) -> None:
        """Ghi giá trị, tự xoá sau `ttl_seconds` giây."""
        ...

    def delete(self, key: str) -> None:
        """Xoá khoá; không có cũng không lỗi."""
        ...

    def increment(self, key: str, ttl_seconds: int, amount: int = 1) -> int | None:
        """Tăng bộ đếm thêm `amount` (âm để trả lại) và trả giá trị mới; lần đầu đặt thời hạn. `None` khi bộ đệm không
        dùng được."""
        ...


REDIS_PAUSE_SECONDS = 30
"""Sau một lần Redis lỗi, bỏ qua Redis chừng này giây — không để mỗi yêu cầu chờ hết thời hạn kết nối."""


class RedisCache:
    """Bộ đệm trên Redis, dùng chung giữa các bản sao của rag-service.

    Redis lỗi thì coi như không có trong đệm, rồi tạm bỏ qua Redis 30 giây: mỗi lần chạm Redis đang chết mất tới 1
    giây chờ, một yêu cầu chạm đệm 4 lần sẽ chậm thêm 4 giây nếu không tạm bỏ qua.
    """

    def __init__(self, client: "redis.Redis") -> None:
        self._client = client
        self._paused_until = 0.0
        self._lock = threading.Lock()

    @classmethod
    def from_url(cls, url: str) -> "RedisCache":
        """Tạo từ địa chỉ `redis://…`; thời hạn chờ ngắn để Redis treo không giữ yêu cầu."""
        return cls(redis.Redis.from_url(url, socket_timeout=1, socket_connect_timeout=1, decode_responses=True))

    def get(self, key: str) -> str | None:
        """Đọc khoá; Redis lỗi hoặc đang tạm bỏ qua thì coi như không có."""
        if self._is_paused():
            return None
        try:
            value = self._client.get(KEY_PREFIX + key)
        except redis.RedisError as error:
            self._pause("đọc", key, error)
            return None
        return value if isinstance(value, str) else None

    def set(self, key: str, value: str, ttl_seconds: int) -> None:
        """Ghi khoá; Redis lỗi hoặc đang tạm bỏ qua thì không ghi."""
        if self._is_paused():
            return
        try:
            self._client.set(KEY_PREFIX + key, value, ex=ttl_seconds)
        except redis.RedisError as error:
            self._pause("ghi", key, error)

    def delete(self, key: str) -> None:
        """Xoá khoá; Redis lỗi hoặc đang tạm bỏ qua thì không xoá."""
        if self._is_paused():
            return
        try:
            self._client.delete(KEY_PREFIX + key)
        except redis.RedisError as error:
            self._pause("xoá", key, error)

    def increment(self, key: str, ttl_seconds: int, amount: int = 1) -> int | None:
        """Tăng nguyên tử trên Redis — mọi bản sao đếm chung; Redis lỗi hoặc đang tạm bỏ qua thì `None`."""
        if self._is_paused():
            return None
        try:
            pipeline = self._client.pipeline()
            pipeline.incrby(KEY_PREFIX + key, amount)
            pipeline.expire(KEY_PREFIX + key, ttl_seconds, nx=True)
            count, _ = pipeline.execute()
        except redis.RedisError as error:
            self._pause("đếm", key, error)
            return None
        return int(count)

    def _is_paused(self) -> bool:
        with self._lock:
            return time.monotonic() < self._paused_until

    def _pause(self, action: str, key: str, error: redis.RedisError) -> None:
        with self._lock:
            self._paused_until = time.monotonic() + REDIS_PAUSE_SECONDS
        logger.warning(
            "Không %s được bộ đệm Redis (khoá %s): %s — bỏ qua Redis %d giây", action, key, error, REDIS_PAUSE_SECONDS
        )


class MemoryCache:
    """Bộ đệm trong bộ nhớ của một tiến trình — cho kiểm thử, không chia sẻ giữa các bản sao."""

    def __init__(self) -> None:
        self._items: dict[str, tuple[str, float]] = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> str | None:
        """Đọc khoá còn hạn."""
        with self._lock:
            item = self._items.get(key)
            if item is None:
                return None
            value, expires_at = item
            if time.monotonic() >= expires_at:
                del self._items[key]
                return None
            return value

    def set(self, key: str, value: str, ttl_seconds: int) -> None:
        """Ghi khoá kèm hạn."""
        with self._lock:
            self._items[key] = (value, time.monotonic() + ttl_seconds)

    def delete(self, key: str) -> None:
        """Xoá khoá."""
        with self._lock:
            self._items.pop(key, None)

    def increment(self, key: str, ttl_seconds: int, amount: int = 1) -> int | None:
        """Tăng bộ đếm trong bộ nhớ; khoá hết hạn thì đếm lại từ `amount`."""
        with self._lock:
            item = self._items.get(key)
            if item is None or time.monotonic() >= item[1]:
                self._items[key] = (str(amount), time.monotonic() + ttl_seconds)
                return amount
            count = int(item[0]) + amount
            self._items[key] = (str(count), item[1])
            return count


def cached_model[M: BaseModel](cache: Cache, key: str, model: type[M], ttl_seconds: int, load: Callable[[], M]) -> M:
    """Đọc qua bộ đệm: còn bản đệm thì dùng, không thì gọi `load` rồi ghi lại (JSON theo tên trường của API).

    Lỗi trong `load` đi thẳng ra ngoài và không ghi gì vào đệm.
    """
    cached = cache.get(key)
    if cached is not None:
        return model.model_validate_json(cached)
    value = load()
    cache.set(key, value.model_dump_json(by_alias=True), ttl_seconds)
    return value
