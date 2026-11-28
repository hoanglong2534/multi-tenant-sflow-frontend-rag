"""Bể kết nối riêng cho từng doanh nghiệp tới CSDL riêng của doanh nghiệp đó.

- Mở lười: bể của một doanh nghiệp chỉ tạo khi có yêu cầu đầu tiên; đóng khi rảnh quá thời hạn cấu hình.
- Không có biến toàn cục giữ "doanh nghiệp hiện tại": mỗi lần lấy kết nối truyền tường minh thông số của doanh
  nghiệp, kết nối trả lại bể trong `finally` — yêu cầu sau không thể dùng nhầm kết nối của yêu cầu trước.
- Lần đầu chạm một doanh nghiệp trong tiến trình thì áp cấu trúc 7 bảng tri thức nếu còn thiếu.
"""

import logging
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass

import psycopg
from pgvector.psycopg import register_vector
from psycopg.conninfo import make_conninfo
from psycopg_pool import ConnectionPool, PoolTimeout

from sflow_rag.clients.schemas import TenantRuntime
from sflow_rag.common.errors import AppError
from sflow_rag.migrations.runner import MigrationError, ensure_schema
from sflow_rag.security.crypto import decrypt_text

logger = logging.getLogger(__name__)

CONNECT_TIMEOUT_SECONDS = 3
"""Chờ mở một kết nối mới tới CSDL."""

ACQUIRE_TIMEOUT_SECONDS = 5.0
"""Chờ lấy kết nối từ bể khi mọi kết nối đang bận."""

APPLICATION_NAME = "sflow-rag"
"""Tên hiện ở `pg_stat_activity` để biết kết nối nào của rag-service."""

TenantConnection = psycopg.Connection[tuple[object, ...]]
"""Kết nối tới CSDL của một doanh nghiệp; dòng đọc ra là tuple."""


def prepare_connection(connection: TenantConnection) -> None:
    """Chuẩn bị kết nối mới mở: đăng ký kiểu `vector` để đọc ghi véc-tơ như danh sách số. Bể đòi kết nối trả về ở
    trạng thái rảnh nên xác nhận giao dịch của câu tra kiểu.

    CSDL thiếu phần mở rộng `vector` thì bỏ qua bước đăng ký: kết nối vẫn mở được để bước áp cấu trúc ngay sau báo rõ
    thiếu gì và cách sửa — nếu để lỗi ở đây, bể chỉ báo chung chung "không lấy được kết nối" sau 5 giây chờ.
    """
    try:
        register_vector(connection)
    except psycopg.ProgrammingError as error:
        logger.warning("CSDL %s chưa có kiểu vector: %s", connection.info.dbname, error)
    connection.commit()


def database_unavailable() -> AppError:
    """503 "Không kết nối được tới dữ liệu doanh nghiệp" — không nêu tên máy chủ hay CSDL."""
    return AppError(503, "MSG-51")


@dataclass
class _TenantPool:
    pool: ConnectionPool[TenantConnection]
    fingerprint: tuple[str, int, str, str, str]
    last_used: float
    schema_ready: bool = False


def _rollback_quietly(connection: TenantConnection, tenant_code: str) -> None:
    """Huỷ giao dịch khi khối dùng kết nối lỗi; kết nối đã đứt thì chỉ ghi cảnh báo để lỗi gốc không bị che."""
    try:
        connection.rollback()
    except psycopg.Error:
        logger.warning("Không huỷ được giao dịch trên kết nối của doanh nghiệp %s", tenant_code, exc_info=True)


class TenantPools:
    """Giữ các bể kết nối theo mã doanh nghiệp. An toàn đa luồng."""

    def __init__(self, aes_key: bytes, max_size: int, idle_seconds: int) -> None:
        self._aes_key = aes_key
        self._max_size = max_size
        self._idle_seconds = idle_seconds
        self._pools: dict[str, _TenantPool] = {}
        self._lock = threading.Lock()

    @contextmanager
    def connection(self, runtime: TenantRuntime) -> Iterator[TenantConnection]:
        """Một kết nối tới CSDL của doanh nghiệp; xong khối thì xác nhận giao dịch, lỗi thì huỷ, rồi trả về bể."""
        entry = self._entry_for(runtime)
        try:
            connection = entry.pool.getconn(timeout=ACQUIRE_TIMEOUT_SECONDS)
        except (PoolTimeout, psycopg.OperationalError) as error:
            logger.warning("Không lấy được kết nối CSDL của doanh nghiệp %s: %s", runtime.tenant_code, error)
            raise database_unavailable() from error
        try:
            self._ensure_schema_once(entry, connection, runtime.tenant_code)
            yield connection
            connection.commit()
        except BaseException as error:
            _rollback_quietly(connection, runtime.tenant_code)
            # Kết nối đứt giữa chừng (CSDL khởi động lại, chuyển máy chủ chính): CSDL không sẵn sàng, không phải lỗi mã
            if isinstance(error, psycopg.OperationalError) and connection.broken:
                logger.warning("Mất kết nối CSDL của doanh nghiệp %s giữa chừng: %s", runtime.tenant_code, error)
                raise database_unavailable() from error
            raise
        finally:
            entry.pool.putconn(connection)

    def open_count(self) -> int:
        """Số bể đang mở — cho trang thử nghiệm và kiểm thử."""
        with self._lock:
            return len(self._pools)

    def close_all(self) -> None:
        """Đóng mọi bể — gọi khi ứng dụng dừng."""
        with self._lock:
            pools = list(self._pools.values())
            self._pools.clear()
        for entry in pools:
            entry.pool.close()

    def _entry_for(self, runtime: TenantRuntime) -> _TenantPool:
        source = runtime.datasource
        password = decrypt_text(source.db_password_encrypted, self._aes_key)
        fingerprint = (source.host, source.port, source.db_name, source.db_user, password)
        stale: list[_TenantPool] = []
        with self._lock:
            entry = self._pools.get(runtime.tenant_code)
            if entry is not None and entry.fingerprint != fingerprint:
                stale.append(entry)  # thông số đổi (đổi mật khẩu, chuyển máy chủ) → bỏ bể cũ
                entry = None
            if entry is None:
                entry = _TenantPool(self._new_pool(runtime.tenant_code, fingerprint), fingerprint, time.monotonic())
                self._pools[runtime.tenant_code] = entry
            entry.last_used = time.monotonic()
            stale.extend(self._pop_idle(keep=runtime.tenant_code))
        for old in stale:
            old.pool.close()
        return entry

    def _new_pool(
        self, tenant_code: str, fingerprint: tuple[str, int, str, str, str]
    ) -> ConnectionPool[TenantConnection]:
        host, port, db_name, db_user, password = fingerprint
        conninfo = make_conninfo(
            host=host,
            port=port,
            dbname=db_name,
            user=db_user,
            password=password,
            connect_timeout=CONNECT_TIMEOUT_SECONDS,
            application_name=APPLICATION_NAME,
        )
        logger.info("Mở bể kết nối cho doanh nghiệp %s", tenant_code)
        # `check`: thử kết nối mỗi lần lấy ra khỏi bể, kết nối đã chết (CSDL vừa khởi động lại) thì bỏ và mở cái mới
        return ConnectionPool(
            conninfo,
            min_size=0,
            max_size=self._max_size,
            open=True,
            name=f"tenant-{tenant_code}",
            check=ConnectionPool.check_connection,
            configure=prepare_connection,
        )

    def _pop_idle(self, keep: str) -> list[_TenantPool]:
        """Gỡ các bể rảnh quá hạn khỏi bảng (gọi khi đang giữ khoá); đóng bể để ngoài khoá."""
        now = time.monotonic()
        idle_codes = [
            code for code, entry in self._pools.items() if code != keep and now - entry.last_used > self._idle_seconds
        ]
        return [self._pools.pop(code) for code in idle_codes]

    @staticmethod
    def _ensure_schema_once(entry: _TenantPool, connection: TenantConnection, tenant_code: str) -> None:
        if entry.schema_ready:
            return
        try:
            applied = ensure_schema(connection)
        except MigrationError as error:
            # CSDL chưa sẵn sàng cho trợ lý (thiếu phần mở rộng, bảng trùng tên…) — người dùng chỉ thấy câu chung,
            # lý do cụ thể nằm ở nhật ký kỹ thuật cho người vận hành
            logger.error("Không áp được cấu trúc tri thức cho doanh nghiệp %s: %s", tenant_code, error)
            raise database_unavailable() from error
        if applied:
            logger.info("Đã áp cấu trúc %s cho doanh nghiệp %s", applied, tenant_code)
        entry.schema_ready = True
