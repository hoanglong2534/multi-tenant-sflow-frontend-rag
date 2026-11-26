"""Kiểm mã tương quan `X-Request-Id`: tự sinh khi thiếu, giữ mã hợp lệ của người gọi, thay mã sai dạng, trả lại
trong phản hồi (cả phản hồi 500 của lỗi chưa xử lý), đưa vào tiêu đề mà điểm cuối đọc được và vào dòng nhật ký."""

import logging
import re
from typing import Annotated

import pytest
from fastapi import FastAPI, Header
from fastapi.testclient import TestClient

from sflow_rag.common.request_id import NO_REQUEST_ID, RequestIdLogFilter, RequestIdMiddleware

GENERATED_ID = re.compile(r"[0-9a-f]{32}")
"""Mã tự sinh: uuid4 dạng 32 ký tự hệ mười sáu."""

logger = logging.getLogger("kiem_thu_ma_tuong_quan")


def _client() -> TestClient:
    app = FastAPI()
    app.add_middleware(RequestIdMiddleware)

    @app.get("/doc-tieu-de")
    def echo(x_request_id: Annotated[str | None, Header()] = None) -> dict[str, str | None]:
        logger.warning("đang xử lý")
        return {"seen": x_request_id}

    @app.get("/loi-bat-ngo")
    def crash() -> None:
        raise RuntimeError("lỗi giả lập")

    return TestClient(app)


def test_thieu_ma_thi_tu_sinh_tra_lai_va_diem_cuoi_doc_duoc_cung_ma() -> None:
    response = _client().get("/doc-tieu-de")
    returned = response.headers["x-request-id"]
    assert GENERATED_ID.fullmatch(returned)
    assert response.json() == {"seen": returned}


def test_ma_hop_le_cua_nguoi_goi_duoc_giu_nguyen() -> None:
    response = _client().get("/doc-tieu-de", headers={"X-Request-Id": "qa-test-req-0001"})
    assert response.headers["x-request-id"] == "qa-test-req-0001"
    assert response.json() == {"seen": "qa-test-req-0001"}


def test_ma_sai_dang_bi_thay_bang_ma_moi() -> None:
    response = _client().get("/doc-tieu-de", headers={"X-Request-Id": "co dau cach;va=ky tu la"})
    returned = response.headers["x-request-id"]
    assert GENERATED_ID.fullmatch(returned)
    assert response.json() == {"seen": returned}


def test_dong_nhat_ky_trong_luc_xu_ly_mang_ma_tuong_quan(caplog: pytest.LogCaptureFixture) -> None:
    caplog.handler.addFilter(RequestIdLogFilter())
    with caplog.at_level(logging.WARNING, logger=logger.name):
        _client().get("/doc-tieu-de", headers={"X-Request-Id": "qa-log-0002"})
    records = [record for record in caplog.records if record.name == logger.name]
    assert [getattr(record, "request_id", None) for record in records] == ["qa-log-0002"]


def test_loi_chua_xu_ly_van_tra_500_kem_ma_tuong_quan_va_nhat_ky_mang_ma(caplog: pytest.LogCaptureFixture) -> None:
    caplog.handler.addFilter(RequestIdLogFilter())
    with caplog.at_level(logging.ERROR):
        response = _client().get("/loi-bat-ngo", headers={"X-Request-Id": "qa-loi-0003"})
    assert response.status_code == 500
    assert response.headers["x-request-id"] == "qa-loi-0003"
    assert response.json()["error"]["code"] == "MSG-50"
    crash_logs = [record for record in caplog.records if "Lỗi không lường trước" in record.getMessage()]
    assert [getattr(record, "request_id", None) for record in crash_logs] == ["qa-loi-0003"]


def test_dong_nhat_ky_ngoai_yeu_cau_ghi_gach_ngang(caplog: pytest.LogCaptureFixture) -> None:
    caplog.handler.addFilter(RequestIdLogFilter())
    with caplog.at_level(logging.WARNING, logger=logger.name):
        logger.warning("việc chạy nền")
    assert getattr(caplog.records[-1], "request_id", None) == NO_REQUEST_ID
