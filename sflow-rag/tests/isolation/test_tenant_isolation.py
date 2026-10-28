"""Kiểm cô lập dữ liệu giữa hai doanh nghiệp trên PostgreSQL thật.

Mỗi CSDL có một dòng đánh dấu riêng. 1.000 lần lấy dữ liệu luân phiên Minh Long ↔ Đại Việt — 500 lần tuần tự qua
API, 500 lần trên 10 luồng song song qua bể kết nối — không lần nào được thấy CSDL hay dòng của doanh nghiệp kia.
"""

from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest
from fastapi.testclient import TestClient

from sflow_rag.clients.http import CallContext
from sflow_rag.context import AppContext
from sflow_rag.main import create_app
from tests.db_server import DbServer
from tests.support import bearer, stub_context

pytestmark = pytest.mark.isolation

TENANTS = ("minhlong", "daiviet")
SEQUENTIAL_REQUESTS = 500
PARALLEL_REQUESTS = 500
PARALLEL_THREADS = 10


def _marker(code: str) -> str:
    return f"dong-danh-dau-{code}"


@pytest.fixture(scope="module")
def isolated_context(db_server: DbServer) -> Iterator[AppContext]:
    """Thành phần của rag-service trỏ vào máy chủ CSDL kiểm thử; mỗi CSDL được ghi một dòng đánh dấu riêng."""
    context = stub_context()
    for code in TENANTS:
        db_server.create_tenant(code)
        with context.open_tenant_connection(code) as connection:
            connection.execute("INSERT INTO chat_sessions (user_id, title) VALUES (1, %s)", (_marker(code),))
    yield context
    context.close()


def _read_as(context: AppContext, code: str) -> tuple[str, list[str]]:
    runtime = context.registry.get(code, CallContext())
    with context.pools.connection(runtime) as connection:
        row = connection.execute("SELECT current_database()").fetchone()
        titles = connection.execute("SELECT title FROM chat_sessions").fetchall()
    database = str(row[0]) if row is not None else ""
    return database, [str(title[0]) for title in titles]


def test_500_yeu_cau_tuan_tu_qua_api_luon_di_dung_csdl(isolated_context: AppContext) -> None:
    """Gọi điểm cuối thử nghiệm luân phiên bằng mã thông báo hai doanh nghiệp: CSDL trả về luôn khớp mã thông báo."""
    client = TestClient(create_app(isolated_context))
    wrong = 0
    for index in range(SEQUENTIAL_REQUESTS):
        code = TENANTS[index % len(TENANTS)]
        data = client.get("/dev/whoami", headers=bearer(code, 1)).json()["data"]
        if data["database"] != f"tenant_{code}" or data["databaseUser"] != f"tenant_{code}_app":
            wrong += 1
    assert wrong == 0


def test_500_lan_doc_tren_10_luong_khong_lan_nao_thay_du_lieu_doanh_nghiep_kia(isolated_context: AppContext) -> None:
    """10 luồng cùng đọc xen kẽ hai doanh nghiệp: mỗi lần chỉ thấy đúng CSDL và đúng dòng đánh dấu của mình."""

    def read(index: int) -> bool:
        code = TENANTS[index % len(TENANTS)]
        database, titles = _read_as(isolated_context, code)
        return database == f"tenant_{code}" and titles == [_marker(code)]

    with ThreadPoolExecutor(max_workers=PARALLEL_THREADS) as executor:
        results = list(executor.map(read, range(PARALLEL_REQUESTS)))
    assert results.count(False) == 0
    assert isolated_context.pools.open_count() == len(TENANTS)


def test_tai_khoan_minh_long_khong_vao_duoc_csdl_dai_viet(db_server: DbServer) -> None:
    """Dù biết mật khẩu của mình, tài khoản Minh Long kết nối vào CSDL Đại Việt bị PostgreSQL từ chối."""
    with pytest.raises(psycopg.OperationalError, match="permission denied"):
        psycopg.connect(db_server.tenant_conninfo("minhlong", "tenant_daiviet"))
