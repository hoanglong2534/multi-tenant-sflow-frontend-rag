"""Kiểm bể kết nối doanh nghiệp khi CSDL ngắt kết nối (khởi động lại, chuyển máy chủ chính) trên PostgreSQL thật.

Giả lập bằng cách cho tài khoản quản trị cắt phiên của rag-service (`pg_terminate_backend`) — với kết nối đó,
kết quả giống hệt CSDL vừa khởi động lại.
"""

from collections.abc import Iterator

import psycopg
import pytest

from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import TenantRuntime
from sflow_rag.common.errors import AppError
from sflow_rag.context import AppContext
from tests.db_server import DbServer
from tests.support import stub_context

TENANT = "minhlong"


@pytest.fixture
def context(db_server: DbServer) -> Iterator[AppContext]:
    """Thành phần của rag-service trỏ vào máy chủ CSDL kiểm thử, bể kết nối mới cho mỗi ca."""
    db_server.create_tenant(TENANT)
    app_context = stub_context()
    yield app_context
    app_context.close()


def _runtime(context: AppContext) -> TenantRuntime:
    return context.registry.get(TENANT, CallContext())


def _backend_pid(connection: psycopg.Connection[tuple[object, ...]]) -> int:
    row = connection.execute("SELECT pg_backend_pid()").fetchone()
    assert row is not None
    return int(str(row[0]))


def _terminate(server: DbServer, pid: int) -> None:
    with psycopg.connect(server.admin_conninfo(), autocommit=True) as admin:
        admin.execute("SELECT pg_terminate_backend(%s)", (pid,))


def test_ket_noi_trong_be_da_bi_cat_thi_lan_lay_sau_tu_mo_ket_noi_moi(context: AppContext, db_server: DbServer) -> None:
    """Kết nối nằm sẵn trong bể bị CSDL cắt: yêu cầu kế tiếp vẫn chạy được, trên một kết nối mới."""
    runtime = _runtime(context)
    with context.pools.connection(runtime) as connection:
        old_pid = _backend_pid(connection)
    _terminate(db_server, old_pid)

    with context.pools.connection(runtime) as connection:
        new_pid = _backend_pid(connection)
    assert new_pid != old_pid


def test_mat_ket_noi_giua_luc_dang_lam_thi_bao_csdl_khong_san_sang(context: AppContext, db_server: DbServer) -> None:
    """Kết nối bị cắt khi yêu cầu đang dùng: báo 503 "không kết nối được tới dữ liệu doanh nghiệp", không phải 500."""
    runtime = _runtime(context)

    def query_after_cut() -> None:
        with context.pools.connection(runtime) as connection:
            _terminate(db_server, _backend_pid(connection))
            connection.execute("SELECT 1")

    with pytest.raises(AppError) as raised:
        query_after_cut()
    assert (raised.value.status_code, raised.value.code) == (503, "MSG-51")


def test_csdl_co_bang_tri_thuc_cua_service_khac_thi_bao_csdl_khong_san_sang(
    context: AppContext, db_server: DbServer
) -> None:
    """Service khác đã tạo trước `knowledge_documents` theo cấu trúc riêng: lần chạm đầu báo 503 "không kết nối được tới
    dữ liệu doanh nghiệp" (lý do cụ thể ghi ở nhật ký kỹ thuật), không phải lỗi 500 khó hiểu giữa chừng."""
    with psycopg.connect(db_server.tenant_conninfo(TENANT, f"tenant_{TENANT}")) as tenant:
        tenant.execute("CREATE TABLE knowledge_documents (id BIGSERIAL PRIMARY KEY, title TEXT)")
    runtime = _runtime(context)
    with pytest.raises(AppError) as raised, context.pools.connection(runtime):
        pass
    assert (raised.value.status_code, raised.value.code) == (503, "MSG-51")
