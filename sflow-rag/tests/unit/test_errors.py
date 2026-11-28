"""Kiểm bộ xử lý lỗi chung: mỗi loại lỗi ra đúng mã HTTP, đúng mã câu báo, đủ bốn khoá, không lộ vết lỗi."""

import errno
import re
from tempfile import SpooledTemporaryFile
from typing import Annotated

import pytest
from fastapi import FastAPI, File, UploadFile
from fastapi.testclient import TestClient

from sflow_rag.common.errors import AppError, FieldProblem, bad_request, install_error_handlers, not_found

SECRET_DETAIL = "SELECT * FROM knowledge_chunks WHERE bi_mat"

MULTIPART_FIELD_LIMIT_BYTES = 1024 * 1024
"""Cỡ tối đa một ô chữ trong thân multipart mà Starlette chịu đọc."""


def _app() -> FastAPI:
    app = FastAPI()
    install_error_handlers(app)

    @app.get("/khong-tim-thay")
    def missing() -> None:
        raise not_found()

    @app.get("/sai-du-lieu")
    def invalid() -> None:
        raise bad_request([FieldProblem("docName", "required")])

    @app.get("/het-luot")
    def quota() -> None:
        raise AppError(429, "MSG-44", action="Dùng khoá riêng của doanh nghiệp.", retry_after_seconds=120)

    @app.get("/so-trang")
    def typed(page: int) -> dict[str, int]:
        return {"page": page}

    @app.get("/loi-bat-ngo")
    def crash_read() -> None:
        raise RuntimeError(SECRET_DETAIL)

    @app.post("/loi-bat-ngo")
    def crash_write() -> None:
        raise RuntimeError(SECRET_DETAIL)

    @app.post("/tai-tep")
    def upload(file: Annotated[UploadFile, File()]) -> dict[str, str]:
        return {"name": file.filename or ""}

    return app


CLIENT = TestClient(_app(), raise_server_exceptions=False)


def _assert_envelope(body: dict[str, object], code: str) -> dict[str, object]:
    assert set(body) == {"success", "data", "meta", "error"}
    assert body["success"] is False
    error = body["error"]
    assert isinstance(error, dict)
    assert error["code"] == code
    assert isinstance(error["fields"], list)
    return error


def test_khong_tim_thay_tra_404_khuon_bon_khoa() -> None:
    """Lỗi không tìm thấy → 404 "Không tìm thấy nội dung bạn yêu cầu"."""
    response = CLIENT.get("/khong-tim-thay")
    assert response.status_code == 404
    _assert_envelope(response.json(), "MSG-32")


def test_sai_du_lieu_tra_400_kem_tung_o_loi() -> None:
    """Lỗi dữ liệu → 400, câu báo có số ô lỗi, `fields` nêu đúng tên trường."""
    response = CLIENT.get("/sai-du-lieu")
    error = _assert_envelope(response.json(), "MSG-58")
    assert response.status_code == 400
    assert "1 ô" in str(error["message"])
    assert error["fields"] == [{"key": "docName", "message": "Bắt buộc nhập."}]


def test_tham_so_sai_kieu_cung_ra_400_va_ten_truong() -> None:
    """`page=abc` bị FastAPI từ chối → vẫn đúng khuôn 400 với ô `page`."""
    response = CLIENT.get("/so-trang", params={"page": "abc"})
    error = _assert_envelope(response.json(), "MSG-58")
    assert response.status_code == 400
    assert error["fields"] == [{"key": "page", "message": "Giá trị không hợp lệ."}]


def test_vuot_han_muc_tra_429_kem_viec_can_lam_va_retry_after() -> None:
    """Lỗi 429 có `error.action` tách khỏi câu báo và tiêu đề `Retry-After`."""
    response = CLIENT.get("/het-luot")
    error = _assert_envelope(response.json(), "MSG-44")
    assert response.status_code == 429
    assert response.headers["Retry-After"] == "120"
    assert error["action"] == "Dùng khoá riêng của doanh nghiệp."


def test_than_yeu_cau_hong_tra_400_khong_tra_404() -> None:
    """Bộ đọc multipart từ chối thân gửi lên (ô chữ vượt 1 MB) → 400 "Dữ liệu gửi lên chưa hợp lệ", không báo nhầm
    "Không tìm thấy"."""
    oversized_field = "x" * (MULTIPART_FIELD_LIMIT_BYTES + 1)
    response = CLIENT.post("/tai-tep", files={"file": ("a.txt", b"noi dung")}, data={"meta": oversized_field})
    assert response.status_code == 400
    error = _assert_envelope(response.json(), "MSG-58")
    assert error["fields"] == [{"key": "body", "message": "Giá trị không hợp lệ."}]


def test_thu_muc_tam_het_cho_khi_doc_than_tra_500_kem_ma_tham_chieu(monkeypatch: pytest.MonkeyPatch) -> None:
    """Máy chủ không ghi được tệp tạm của phần tải lên (hết chỗ) → 500 kèm mã tham chiếu, không báo "Không tìm thấy"
    và không lộ câu lỗi của hệ điều hành."""

    def disk_full(*_args: object, **_kwargs: object) -> None:
        raise OSError(errno.ENOSPC, "No space left on device /tmp/bi-mat")

    monkeypatch.setattr(SpooledTemporaryFile, "write", disk_full)
    response = CLIENT.post("/tai-tep", files={"file": ("a.txt", b"noi dung")})
    assert response.status_code == 500
    error = _assert_envelope(response.json(), "MSG-59")
    assert re.fullmatch(r"[0-9A-F]{8}", str(error["reference"]))
    assert "bi-mat" not in response.text


def test_duong_dan_khong_co_tra_404_khuon_bon_khoa() -> None:
    """Đường dẫn không tồn tại cũng trả khuôn bốn khoá, không trả `{"detail": …}` của FastAPI."""
    response = CLIENT.get("/khong-co-duong-nay")
    assert response.status_code == 404
    _assert_envelope(response.json(), "MSG-32")


def test_loi_bat_ngo_khi_doc_tra_500_khong_tai_duoc_kem_ma_tham_chieu() -> None:
    """Lỗi bất ngờ ở thao tác đọc → 500 "Không tải được dữ liệu", mã tham chiếu 8 ký tự, không lộ câu truy vấn."""
    response = CLIENT.get("/loi-bat-ngo")
    error = _assert_envelope(response.json(), "MSG-50")
    assert response.status_code == 500
    assert re.fullmatch(r"[0-9A-F]{8}", str(error["reference"]))
    assert SECRET_DETAIL not in response.text


def test_loi_bat_ngo_khi_ghi_tra_500_thao_tac_chua_thuc_hien_va_dien_ma() -> None:
    """Lỗi bất ngờ ở thao tác ghi → 500 "thao tác chưa được thực hiện", câu báo có đúng mã tham chiếu."""
    response = CLIENT.post("/loi-bat-ngo")
    error = _assert_envelope(response.json(), "MSG-59")
    assert str(error["reference"]) in str(error["message"])
    assert SECRET_DETAIL not in response.text


def test_cau_bao_theo_tieng_anh_khi_nguoi_goi_dung_tieng_anh() -> None:
    """Tiêu đề `Accept-Language: en` → câu báo tiếng Anh, mã câu báo không đổi."""
    response = CLIENT.get("/khong-tim-thay", headers={"Accept-Language": "en"})
    error = _assert_envelope(response.json(), "MSG-32")
    assert str(error["message"]).startswith("The content you requested was not found")
