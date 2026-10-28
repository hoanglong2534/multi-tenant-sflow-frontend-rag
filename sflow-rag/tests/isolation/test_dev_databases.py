"""Kiểm CSDL dev do `dev.reset_db` dựng: mỗi doanh nghiệp một CSDL, tài khoản không vào được CSDL của nơi khác.

Cần PostgreSQL dev đang chạy và đã chạy `uv run python -m dev.reset_db`; không thì bỏ qua cả tệp kèm lý do.
"""

import psycopg
import pytest

from dev.be_stub.seed import TENANT_CODES
from dev.dev_config import DevSettings
from dev.reset_db import REQUIRED_EXTENSIONS, can_connect, check_extensions

pytestmark = pytest.mark.isolation

# Chụp cấu hình CSDL dev lúc pytest nạp tệp. Không đọc lại trong từng ca: máy chủ CSDL dùng một lần của các ca
# tích hợp ghi đè `DEV_PG_*` suốt phiên, đọc lại sẽ kiểm nhầm sang máy chủ đó. Pha nạp tệp luôn xong trước
# khi ca nào chạy nên giá trị này là của CSDL dev (`.env` hoặc biến môi trường của người chạy).
DEV_SETTINGS = DevSettings()


@pytest.fixture(scope="module")
def dev_database_problem() -> str | None:
    """Dò CSDL dev MỘT lần cho cả tệp (dò cổng đóng trên Windows mất vài giây); trả lý do bỏ qua hoặc `None`."""
    try:
        with psycopg.connect(DEV_SETTINGS.admin_conninfo(), connect_timeout=3) as connection:
            rows = connection.execute("SELECT datname FROM pg_database").fetchall()
    except psycopg.OperationalError:
        return "CSDL dev chưa chạy — docker compose -f docker-compose.dev.yml up -d"
    existing = {str(row[0]) for row in rows}
    missing = [code for code in TENANT_CODES if f"tenant_{code}" not in existing]
    if missing:
        return f"Chưa dựng CSDL mẫu {missing} — uv run python -m dev.reset_db"
    return None


@pytest.fixture(autouse=True)
def require_dev_database(dev_database_problem: str | None) -> None:
    """Bỏ qua từng ca khi CSDL dev chưa sẵn sàng."""
    if dev_database_problem is not None:
        pytest.skip(dev_database_problem)


@pytest.mark.parametrize("code", TENANT_CODES)
def test_csdl_moi_doanh_nghiep_co_san_vector_va_unaccent(code: str) -> None:
    """Hai phần mở rộng cài ở template1 nên CSDL nào tạo sau cũng có."""
    assert check_extensions(DEV_SETTINGS, code) == [], REQUIRED_EXTENSIONS


@pytest.mark.parametrize("own", TENANT_CODES)
@pytest.mark.parametrize("target", TENANT_CODES)
def test_tai_khoan_chi_vao_duoc_csdl_cua_chinh_doanh_nghiep_minh(own: str, target: str) -> None:
    """Tài khoản `tenant_minhlong_app` vào được `tenant_minhlong`, bị từ chối ở `tenant_daiviet` và ngược lại."""
    assert can_connect(DEV_SETTINGS, own, target) is (own == target)
