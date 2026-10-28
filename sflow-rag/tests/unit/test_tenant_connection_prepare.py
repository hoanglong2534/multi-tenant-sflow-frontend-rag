"""Bước chuẩn bị mỗi kết nối mới của bể — không cần CSDL: CSDL thiếu kiểu `vector` thì vẫn trả kết nối dùng được."""

import psycopg
import pytest

from sflow_rag.tenancy import pools


class _FakeInfo:
    dbname = "tenant_thieu"


class _FakeConnection:
    """Kết nối giả: chỉ ghi lại số lần xác nhận giao dịch."""

    def __init__(self) -> None:
        self.info = _FakeInfo()
        self.commits = 0

    def commit(self) -> None:
        self.commits += 1


def test_thieu_kieu_vector_thi_bo_qua_dang_ky_va_van_xac_nhan(monkeypatch: pytest.MonkeyPatch) -> None:
    """Đăng ký kiểu báo "không có kiểu vector" → không ném lỗi, vẫn xác nhận giao dịch để bể nhận lại kết nối."""

    def missing_vector(_connection: object) -> None:
        raise psycopg.ProgrammingError("vector type not found in the database")

    monkeypatch.setattr(pools, "register_vector", missing_vector)
    connection = _FakeConnection()
    pools.prepare_connection(connection)  # type: ignore[arg-type]  # kết nối giả chỉ có hai thuộc tính cần dùng
    assert connection.commits == 1
