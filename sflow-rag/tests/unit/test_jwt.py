"""Kiểm mã thông báo: đọc đúng danh tính, từ chối mọi dạng hỏng, sai khoá, hết hạn, sai phạm vi, đổi thuật toán."""

import base64
import json

import pytest

from sflow_rag.common.errors import AppError
from sflow_rag.config import get_settings
from sflow_rag.security.jwt import caller_from_header
from tests.support import sign_token


def _status_and_code(authorization: str | None) -> tuple[int, str]:
    with pytest.raises(AppError) as caught:
        caller_from_header(authorization, get_settings().jwt_key)
    return caught.value.status_code, caught.value.code


def test_ma_thong_bao_hop_le_doc_ra_nguoi_va_doanh_nghiep() -> None:
    """Mã thông báo đúng → id người dùng và mã doanh nghiệp từ claim, giữ nguyên mã để chuyển tiếp."""
    token = sign_token("minhlong", 7)
    caller = caller_from_header(f"Bearer {token}", get_settings().jwt_key)
    assert (caller.user_id, caller.tenant_code, caller.token) == (7, "minhlong", token)


@pytest.mark.parametrize("authorization", [None, "", "Basic abc", "Bearer ", "Bearer khong.phai.jwt"])
def test_thieu_hoac_sai_dang_thi_het_phien(authorization: str | None) -> None:
    """Thiếu tiêu đề, sai kiểu xác thực, chuỗi không phải mã thông báo → 401."""
    assert _status_and_code(authorization) == (401, "MSG-16")


def test_ky_bang_khoa_khac_thi_het_phien() -> None:
    """Chữ ký không khớp khoá dùng chung → 401."""
    assert _status_and_code(f"Bearer {sign_token('minhlong', 7, key=bytes(32))}") == (401, "MSG-16")


def test_het_han_thi_het_phien() -> None:
    """Mã thông báo quá hạn → 401."""
    assert _status_and_code(f"Bearer {sign_token('minhlong', 7, lifetime=-60)}") == (401, "MSG-16")


def test_ma_thong_bao_nen_tang_bi_cam() -> None:
    """Không có claim `tenant` (quản trị nền tảng) → 403 — rag-service chỉ phục vụ doanh nghiệp."""
    assert _status_and_code(f"Bearer {sign_token(None, 1)}") == (403, "MSG-30")


@pytest.mark.parametrize(("tenant", "subject"), [("MinhLong!", 7), ("minhlong", "abc")])
def test_ma_doanh_nghiep_hay_id_sai_dang_thi_het_phien(tenant: str, subject: str | int) -> None:
    """Mã doanh nghiệp sai quy ước hoặc `sub` không phải số → 401."""
    assert _status_and_code(f"Bearer {sign_token(tenant, subject)}") == (401, "MSG-16")


def test_ma_thong_bao_khong_ky_alg_none_bi_tu_choi() -> None:
    """Mã thông báo tự khai `alg: none` (không chữ ký) không được chấp nhận."""

    def part(value: dict[str, object]) -> str:
        return base64.urlsafe_b64encode(json.dumps(value).encode()).rstrip(b"=").decode()

    unsigned = f"{part({'alg': 'none'})}.{part({'sub': '1', 'tenant': 'minhlong', 'exp': 9999999999})}."
    assert _status_and_code(f"Bearer {unsigned}") == (401, "MSG-16")
