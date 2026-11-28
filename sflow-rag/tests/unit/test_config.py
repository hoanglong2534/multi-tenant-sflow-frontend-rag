"""Kiểm cấu hình: chọn địa chỉ service, dừng sớm khi thiếu biến hay khoá sai độ dài."""

import base64

import pytest
from pydantic import ValidationError

from sflow_rag.config import BackendService, Settings, get_settings


def test_service_chua_khai_dia_chi_rieng_thi_dung_dia_chi_chung() -> None:
    """Biến riêng của một service để trống thì lấy `SFLOW_BE_BASE_URL` — cách chạy với BE giả lập."""
    settings = get_settings()
    assert settings.service_url(BackendService.PLATFORM) == "http://be-stub.test"
    assert settings.service_url(BackendService.TICKET) == "http://be-stub.test"


def test_dia_chi_rieng_uu_tien_hon_dia_chi_chung_va_bo_dau_gach_cuoi(monkeypatch: pytest.MonkeyPatch) -> None:
    """Khai `SFLOW_URL_ORG` thì org-service đi đúng địa chỉ đó; dấu `/` cuối bị bỏ để ghép đường dẫn không lỗi."""
    monkeypatch.setenv("SFLOW_URL_ORG", "http://org-service:8082/")
    settings = get_settings()
    assert settings.service_url(BackendService.ORG) == "http://org-service:8082"
    assert settings.service_url(BackendService.PLATFORM) == "http://be-stub.test"


def test_thieu_dia_chi_service_thi_dung_ngay_va_noi_ten_bien(monkeypatch: pytest.MonkeyPatch) -> None:
    """Không khai địa chỉ nào cho ticket-service thì khởi động lỗi, câu lỗi chỉ đúng biến phải đặt."""
    monkeypatch.setenv("SFLOW_BE_BASE_URL", "")
    monkeypatch.setenv("SFLOW_URL_PLATFORM", "http://platform-service:8087")
    monkeypatch.setenv("SFLOW_URL_ORG", "http://org-service:8082")
    with pytest.raises(ValidationError, match="SFLOW_URL_TICKET"):
        Settings(_env_file=None)


def test_khoa_aes_sai_do_dai_thi_dung_ngay(monkeypatch: pytest.MonkeyPatch) -> None:
    """Khoá AES phải đúng 32 byte; khoá 16 byte bị từ chối lúc khởi động."""
    monkeypatch.setenv("SFLOW_APP_AES_KEY_BASE64", base64.b64encode(bytes(16)).decode())
    with pytest.raises(ValidationError, match="đúng 32 byte"):
        Settings(_env_file=None)


def test_khoa_ky_khong_phai_base64_thi_dung_ngay(monkeypatch: pytest.MonkeyPatch) -> None:
    """Khoá ký mã thông báo không phải base64 thì báo rõ tên biến."""
    monkeypatch.setenv("SFLOW_JWT_SECRET_BASE64", "khong-phai-base64!!")
    with pytest.raises(ValidationError, match="SFLOW_JWT_SECRET_BASE64"):
        Settings(_env_file=None)


def test_ma_xac_thuc_noi_bo_khong_duoc_trong(monkeypatch: pytest.MonkeyPatch) -> None:
    """Mã xác thực nội bộ rỗng thì mọi đường nội bộ coi như không khoá — chặn từ lúc khởi động."""
    monkeypatch.setenv("SFLOW_INTERNAL_TOKEN", "   ")
    with pytest.raises(ValidationError, match="SFLOW_INTERNAL_TOKEN"):
        Settings(_env_file=None)
