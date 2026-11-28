"""Kiểm bộ đệm: hết hạn đúng lúc; Redis lỗi thì coi như không có trong đệm, không làm hỏng yêu cầu."""

import pytest
import redis

from sflow_rag.common.cache import KEY_PREFIX, MemoryCache, RedisCache


def test_bo_dem_bo_nho_tra_gia_tri_con_han_va_xoa_khi_het_han(monkeypatch: pytest.MonkeyPatch) -> None:
    """Giá trị đọc được trong thời hạn; quá thời hạn thì như chưa ghi."""
    clock = [1000.0]
    monkeypatch.setattr("sflow_rag.common.cache.time.monotonic", lambda: clock[0])
    cache = MemoryCache()
    cache.set("profile:minhlong:1", "x", ttl_seconds=30)
    clock[0] += 29
    assert cache.get("profile:minhlong:1") == "x"
    clock[0] += 2
    assert cache.get("profile:minhlong:1") is None


class _RecordingRedis:
    """Redis giả: ghi lại khoá được dùng, hoặc ném lỗi kết nối."""

    def __init__(self, broken: bool) -> None:
        self.broken = broken
        self.keys: list[str] = []

    def get(self, key: str) -> str | None:
        self._touch(key)
        return "giá trị"

    def set(self, key: str, value: str, ex: int) -> None:
        self._touch(key)

    def delete(self, key: str) -> None:
        self._touch(key)

    def _touch(self, key: str) -> None:
        if self.broken:
            raise redis.ConnectionError("Redis không chạy")
        self.keys.append(key)


def test_moi_khoa_redis_mang_tien_to_rieng_cua_rag() -> None:
    """Khoá ghi xuống Redis luôn có tiền tố `rag:` — không đụng khoá của service khác."""
    fake = _RecordingRedis(broken=False)
    cache = RedisCache(fake)  # type: ignore[arg-type]  # Redis giả chỉ có ba hàm cần dùng
    cache.set("runtime:minhlong", "{}", 300)
    cache.get("runtime:minhlong")
    cache.delete("runtime:minhlong")
    assert fake.keys == [KEY_PREFIX + "runtime:minhlong"] * 3


def test_redis_loi_mot_lan_thi_tam_bo_qua_30_giay_roi_thu_lai(monkeypatch: pytest.MonkeyPatch) -> None:
    """Sau lần lỗi đầu, các lần sau không chạm Redis (không chờ thêm); quá 30 giây thì thử lại Redis."""
    clock = [1000.0]
    monkeypatch.setattr("sflow_rag.common.cache.time.monotonic", lambda: clock[0])
    fake = _RecordingRedis(broken=True)
    cache = RedisCache(fake)  # type: ignore[arg-type]  # Redis giả chỉ có ba hàm cần dùng
    cache.get("runtime:minhlong")
    fake.broken = False
    cache.get("profile:minhlong:1")
    cache.set("profile:minhlong:1", "{}", 30)
    assert fake.keys == []
    clock[0] += 31
    assert cache.get("runtime:minhlong") == "giá trị"
    assert fake.keys == [KEY_PREFIX + "runtime:minhlong"]


def test_redis_loi_thi_doc_ra_khong_co_va_ghi_khong_nem_loi() -> None:
    """Redis mất kết nối: đọc trả `None`, ghi và xoá chỉ ghi cảnh báo."""
    cache = RedisCache(_RecordingRedis(broken=True))  # type: ignore[arg-type]  # như trên
    assert cache.get("runtime:minhlong") is None
    cache.set("runtime:minhlong", "{}", 300)
    cache.delete("runtime:minhlong")


def test_bo_dem_bo_nho_tang_dan_va_dem_lai_khi_het_han(monkeypatch: pytest.MonkeyPatch) -> None:
    """Bộ đếm tăng 1, 2, 3 trong thời hạn; quá thời hạn thì đếm lại từ 1."""
    clock = [1000.0]
    monkeypatch.setattr("sflow_rag.common.cache.time.monotonic", lambda: clock[0])
    cache = MemoryCache()
    assert [cache.increment("rate:embed:1", 120) for _ in range(3)] == [1, 2, 3]
    clock[0] += 121
    assert cache.increment("rate:embed:1", 120) == 1


def test_redis_loi_thi_bo_dem_tra_khong_co() -> None:
    """Redis mất kết nối: đếm trả `None` để nơi gọi tự quyết (bộ giới hạn tốc độ cho qua)."""

    class _BrokenPipelineRedis:
        def pipeline(self) -> "_BrokenPipelineRedis":
            return self

        def incrby(self, key: str, amount: int) -> None:
            return None

        def expire(self, key: str, seconds: int, nx: bool) -> None:
            return None

        def execute(self) -> list[int]:
            raise redis.ConnectionError("Redis không chạy")

    cache = RedisCache(_BrokenPipelineRedis())  # type: ignore[arg-type]  # Redis giả chỉ có các hàm cần dùng
    assert cache.increment("rate:embed:1", 120) is None
