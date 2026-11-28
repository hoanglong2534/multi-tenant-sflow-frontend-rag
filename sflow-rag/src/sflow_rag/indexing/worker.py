"""Bộ chạy nền đánh chỉ mục: một luồng điều phối và vài luồng làm việc ngay trong tiến trình rag-service.

- Tối đa `concurrency` việc cùng lúc trên cả tiến trình, và mỗi doanh nghiệp một việc một lúc — doanh nghiệp tải
  nhiều tài liệu không chiếm hết chỗ của doanh nghiệp khác.
- Được đánh thức ngay khi có tài liệu tải lên; ngoài ra cứ mỗi `sweep_interval` quét bù mọi doanh nghiệp có trợ lý
  (phòng khi lần đánh thức bị lỡ, hoặc đến hạn thử lại).
- Lúc khởi động xếp lại mọi tệp đang xử lý dở; khi đang chạy, tệp nhận quá `stale_after` mà chưa xong cũng được xếp
  lại (luồng làm việc bị treo, bản sao khác bị tắt).
"""

import logging
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from contextlib import AbstractContextManager
from datetime import UTC, datetime, timedelta

from sflow_rag.common.errors import AppError
from sflow_rag.indexing.queue import IndexJob, claim_next, requeue_interrupted
from sflow_rag.tenancy.pools import TenantConnection

logger = logging.getLogger(__name__)

JobHandler = Callable[[str, IndexJob], None]
"""Hàm xử lý một việc: nhận mã doanh nghiệp và việc đã nhận, tự mở kết nối khi cần, tự ghi kết quả vào CSDL."""

ConnectionOpener = Callable[[str], AbstractContextManager[TenantConnection]]
"""Mở kết nối tới CSDL của một doanh nghiệp theo mã; xác nhận giao dịch khi ra khỏi khối `with`."""

DEFAULT_CONCURRENCY = 2
"""Số việc cùng lúc trên một tiến trình."""

DEFAULT_SWEEP_INTERVAL = timedelta(minutes=2)
"""Chu kỳ quét bù mọi doanh nghiệp."""

DEFAULT_STALE_AFTER = timedelta(minutes=15)
"""Việc đang xử lý quá chừng này là bị bỏ dở."""

STOP_TIMEOUT_SECONDS = 30.0
"""Chờ luồng điều phối dừng khi tắt ứng dụng."""


class IndexingWorker:
    """Nhận việc từ hàng đợi của mọi doanh nghiệp có trợ lý và giao cho hàm xử lý."""

    def __init__(
        self,
        list_tenants: Callable[[], list[str]],
        open_connection: ConnectionOpener,
        handler: JobHandler,
        *,
        concurrency: int = DEFAULT_CONCURRENCY,
        sweep_interval: timedelta = DEFAULT_SWEEP_INTERVAL,
        stale_after: timedelta = DEFAULT_STALE_AFTER,
    ) -> None:
        self._list_tenants = list_tenants
        self._open_connection = open_connection
        self._handler = handler
        self._concurrency = concurrency
        self._sweep_seconds = sweep_interval.total_seconds()
        self._stale_after = stale_after
        self._lock = threading.Lock()
        self._pending: set[str] = set()
        """Doanh nghiệp có thể có việc, chờ được giao luồng."""
        self._running: set[str] = set()
        """Doanh nghiệp đang có một luồng xử lý việc."""
        self._wakeup = threading.Event()
        self._stopping = threading.Event()
        self._executor = ThreadPoolExecutor(max_workers=concurrency, thread_name_prefix="rag-index")
        self._dispatcher: threading.Thread | None = None

    def start(self) -> None:
        """Xếp lại mọi việc đang xử lý dở rồi bắt đầu luồng điều phối."""
        for tenant_code in self._tenant_codes():
            self._requeue(tenant_code, claimed_before=None)
            self.wake(tenant_code)
        self._dispatcher = threading.Thread(target=self._dispatch_loop, name="rag-index-dispatch", daemon=True)
        self._dispatcher.start()

    def wake(self, tenant_code: str) -> None:
        """Báo doanh nghiệp vừa có việc mới — gọi sau khi tải tài liệu lên."""
        with self._lock:
            self._pending.add(tenant_code)
        self._wakeup.set()

    def stop(self) -> None:
        """Dừng nhận việc mới, chờ việc đang chạy xong rồi thoát."""
        self._stopping.set()
        self._wakeup.set()
        if self._dispatcher is not None:
            self._dispatcher.join(timeout=STOP_TIMEOUT_SECONDS)
        self._executor.shutdown(wait=True, cancel_futures=True)

    def drain(self, tenant_code: str) -> int:
        """Làm lần lượt mọi việc tới lượt của một doanh nghiệp cho tới khi hết. Trả số việc đã làm.

        Luồng làm việc gọi hàm này; kiểm thử gọi thẳng để chạy đồng bộ.
        """
        done = 0
        while not self._stopping.is_set():
            job = self._claim(tenant_code)
            if job is None:
                return done
            self._run(tenant_code, job)
            done += 1
        return done

    def _dispatch_loop(self) -> None:
        next_sweep = time.monotonic()
        while not self._stopping.is_set():
            if time.monotonic() >= next_sweep:
                self._sweep()
                next_sweep = time.monotonic() + self._sweep_seconds
            self._dispatch()
            self._wakeup.wait(timeout=max(next_sweep - time.monotonic(), 0))
            self._wakeup.clear()

    def _sweep(self) -> None:
        """Xếp lại việc bị bỏ dở và đánh dấu mọi doanh nghiệp có trợ lý là có thể có việc."""
        cutoff = datetime.now(UTC) - self._stale_after
        for tenant_code in self._tenant_codes():
            self._requeue(tenant_code, claimed_before=cutoff)
            with self._lock:
                self._pending.add(tenant_code)

    def _dispatch(self) -> None:
        """Giao luồng cho doanh nghiệp đang chờ: còn chỗ trống và doanh nghiệp đó chưa có luồng nào."""
        with self._lock:
            for tenant_code in sorted(self._pending):
                if len(self._running) >= self._concurrency:
                    return
                if tenant_code in self._running:
                    continue
                self._pending.discard(tenant_code)
                self._running.add(tenant_code)
                self._executor.submit(self._drain_then_release, tenant_code)

    def _drain_then_release(self, tenant_code: str) -> None:
        try:
            self.drain(tenant_code)
        except Exception:
            logger.exception("Luồng đánh chỉ mục của doanh nghiệp %s dừng vì lỗi", tenant_code)
        finally:
            with self._lock:
                self._running.discard(tenant_code)
            self._wakeup.set()

    def _claim(self, tenant_code: str) -> IndexJob | None:
        """Nhận một việc trong giao dịch riêng, xác nhận ngay. Doanh nghiệp không còn được phục vụ hay CSDL không
        kết nối được thì coi như không có việc — lần quét bù sau thử lại."""
        try:
            with self._open_connection(tenant_code) as connection:
                return claim_next(connection)
        except AppError as error:
            logger.warning("Bỏ qua hàng đợi của doanh nghiệp %s lần này: %s", tenant_code, error)
            return None

    def _run(self, tenant_code: str, job: IndexJob) -> None:
        """Gọi hàm xử lý. Lỗi bất ngờ chỉ ghi nhật ký; tệp giữ trạng thái đang xử lý tới khi bị coi là bỏ dở."""
        try:
            self._handler(tenant_code, job)
        except Exception:
            logger.exception("Xử lý tệp %s của doanh nghiệp %s lỗi bất ngờ", job.file_id, tenant_code)

    def _requeue(self, tenant_code: str, claimed_before: datetime | None) -> None:
        try:
            with self._open_connection(tenant_code) as connection:
                count = requeue_interrupted(connection, claimed_before)
        except AppError as error:
            logger.warning("Không xếp lại được hàng đợi của doanh nghiệp %s: %s", tenant_code, error)
            return
        if count:
            logger.info("Xếp lại %d tệp xử lý dở của doanh nghiệp %s", count, tenant_code)

    def _tenant_codes(self) -> list[str]:
        """Doanh nghiệp có trợ lý; platform-service không gọi được thì danh sách rỗng, lần quét sau thử lại."""
        try:
            return self._list_tenants()
        except Exception:
            logger.exception("Không lấy được danh sách doanh nghiệp có trợ lý")
            return []
