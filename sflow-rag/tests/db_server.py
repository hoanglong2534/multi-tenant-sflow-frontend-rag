"""PostgreSQL 18 + pgvector dùng một lần cho kiểm thử, dựng bằng testcontainers, làm đúng các bước khởi tạo tenant:
cài `vector`, `unaccent` vào template1 → mỗi doanh nghiệp một tài khoản, một CSDL → `REVOKE CONNECT … FROM PUBLIC`.

BE giả lập đọc địa chỉ CSDL từ biến `DEV_PG_*`, nên khi máy chủ này chạy, thông số chạy của doanh nghiệp trả về
trỏ đúng vào nó. Docker không chạy thì bỏ qua ca kèm lý do. Tệp nạp làm plugin ở conftest gốc — mọi thư mục kiểm thử
dùng chung một máy chủ.
"""

import os
from collections.abc import Iterator
from dataclasses import dataclass

import psycopg
import pytest
from testcontainers.community.postgres import PostgresContainer

from dev.dev_config import get_dev_settings
from dev.reset_db import recreate_tenant_database

PG_IMAGE = "pgvector/pgvector:pg18"
ADMIN_PASSWORD = "test_admin"
TENANTS_WITH_DATABASE = ("minhlong", "daiviet")


@dataclass(frozen=True)
class DbServer:
    """Máy chủ CSDL đang chạy cho kiểm thử."""

    host: str
    port: int

    def admin_conninfo(self, db_name: str = "postgres") -> str:
        """Kết nối bằng tài khoản quản trị."""
        return f"host={self.host} port={self.port} dbname={db_name} user=postgres password={ADMIN_PASSWORD}"

    def tenant_conninfo(self, own_code: str, target_db: str) -> str:
        """Kết nối bằng tài khoản của một doanh nghiệp tới một CSDL bất kỳ."""
        password = get_dev_settings().tenant_db_password(own_code)
        return f"host={self.host} port={self.port} dbname={target_db} user=tenant_{own_code}_app password={password}"

    def create_tenant(self, code: str) -> None:
        """Tạo (lại) tài khoản và CSDL của một doanh nghiệp."""
        with psycopg.connect(self.admin_conninfo(), autocommit=True) as admin:
            recreate_tenant_database(admin, code, get_dev_settings().tenant_db_password(code))


def _start_container() -> PostgresContainer:
    # Tạo đối tượng đã dò Docker, nên tạo cũng nằm trong khối bắt lỗi; mọi lỗi ở đây đều nghĩa là không có Docker
    try:
        container = PostgresContainer(
            PG_IMAGE, username="postgres", password=ADMIN_PASSWORD, dbname="postgres", driver=None
        )
        container.start()
    except Exception as error:
        pytest.skip(
            f"Không dựng được PostgreSQL bằng Docker ({type(error).__name__}) — bật Docker Desktop rồi chạy lại"
        )
    return container


def _install_extensions(server: DbServer) -> None:
    with psycopg.connect(server.admin_conninfo("template1"), autocommit=True) as admin:
        admin.execute("CREATE EXTENSION IF NOT EXISTS vector")
        admin.execute("CREATE EXTENSION IF NOT EXISTS unaccent")


@pytest.fixture(scope="session")
def db_server() -> Iterator[DbServer]:
    """Máy chủ CSDL cho cả phiên kiểm thử, kèm CSDL của Minh Long và Đại Việt; trỏ BE giả lập vào máy chủ này."""
    container = _start_container()
    host = container.get_container_host_ip()
    server = DbServer(host="127.0.0.1" if host == "localhost" else host, port=int(container.get_exposed_port(5432)))
    saved = {name: os.environ.get(name) for name in ("DEV_PG_HOST", "DEV_PG_PORT", "DEV_PG_ADMIN_PASSWORD")}
    os.environ.update(DEV_PG_HOST=server.host, DEV_PG_PORT=str(server.port), DEV_PG_ADMIN_PASSWORD=ADMIN_PASSWORD)
    get_dev_settings.cache_clear()
    try:
        _install_extensions(server)
        for code in TENANTS_WITH_DATABASE:
            server.create_tenant(code)
        yield server
    finally:
        for name, value in saved.items():
            if value is None:
                os.environ.pop(name, None)
            else:
                os.environ[name] = value
        get_dev_settings.cache_clear()
        container.stop()
