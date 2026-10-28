"""Bộ đếm trên Redis thật (dựng bằng Docker): hai bản sao rag-service đếm chung một bộ đếm, khoá có thời hạn và mang
tiền tố riêng của rag-service. Docker không chạy thì bỏ qua kèm lý do."""

from collections.abc import Iterator

import pytest
import redis

from sflow_rag.common.cache import KEY_PREFIX, RedisCache


@pytest.fixture(scope="module")
def redis_url() -> Iterator[str]:
    """Redis dùng một lần cho tệp kiểm thử này."""
    # Tạo đối tượng đã dò Docker, nên tạo cũng nằm trong khối bắt lỗi; mọi lỗi ở đây đều nghĩa là không có Docker
    try:
        from testcontainers.community.redis import RedisContainer

        container = RedisContainer("redis:7-alpine")
        container.start()
    except Exception as error:
        pytest.skip(f"Không dựng được Redis bằng Docker ({type(error).__name__}) — bật Docker Desktop rồi chạy lại")
    host = container.get_container_host_ip()
    yield f"redis://{host}:{container.get_exposed_port(6379)}/0"
    container.stop()


def test_hai_ban_sao_dem_chung_mot_bo_dem_co_thoi_han(redis_url: str) -> None:
    """Hai bộ đệm (như hai bản sao) tăng xen kẽ: ra 1, 2, 3, 4; khoá trên Redis có tiền tố `rag:` và có thời hạn."""
    first = RedisCache.from_url(redis_url)
    second = RedisCache.from_url(redis_url)
    counts = [first.increment("rate:embed:42", 120), second.increment("rate:embed:42", 120)]
    counts += [first.increment("rate:embed:42", 120), second.increment("rate:embed:42", 120)]
    assert counts == [1, 2, 3, 4]
    raw = redis.Redis.from_url(redis_url, decode_responses=True)
    ttl = raw.ttl(KEY_PREFIX + "rate:embed:42")
    assert isinstance(ttl, int)
    assert 0 < ttl <= 120
