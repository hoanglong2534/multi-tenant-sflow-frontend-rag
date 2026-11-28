"""Hợp đồng điểm cuối hồ sơ quyền của người hỏi ở org-service."""

import pytest

from sflow_rag.clients.schemas import AccessProfile
from tests.contract.conftest import ContractTarget, assert_envelope_error, sign_token

pytestmark = pytest.mark.contract

PROFILE_PATH = "/internal/users/me/access-profile"


def _headers(target: ContractTarget, token: str | None) -> dict[str, str]:
    headers = {"X-Internal-Token": target.internal_token}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def test_ho_so_quyen_doc_duoc_bang_mo_hinh_cua_rag(org_target: ContractTarget) -> None:
    """Quản trị doanh nghiệp Minh Long: đọc trọn bằng mô hình; chuỗi đơn vị bắt đầu từ đơn vị của chính người đó."""
    token = sign_token({"sub": "1", "tenant": "minhlong"})
    response = org_target.client.get(PROFILE_PATH, headers=_headers(org_target, token))
    assert response.status_code == 200, response.text
    profile = AccessProfile.model_validate(response.json()["data"])
    assert profile.user_id == 1
    if profile.department_id is not None:
        assert profile.department_chain[0] == profile.department_id
    assert "KNOWLEDGE_MANAGE" in profile.permissions


def test_thieu_ma_thong_bao_nguoi_dung_thi_het_phien(org_target: ContractTarget) -> None:
    """Không chuyển tiếp mã thông báo của người hỏi → 401 "Phiên làm việc đã hết hạn"."""
    response = org_target.client.get(PROFILE_PATH, headers=_headers(org_target, None))
    assert_envelope_error(response, 401, "MSG-16")


def test_ma_thong_bao_ky_sai_khoa_thi_het_phien(org_target: ContractTarget) -> None:
    """Chữ ký không khớp khoá dùng chung → 401."""
    token = sign_token({"sub": "1", "tenant": "minhlong"}, key=bytes(32))
    response = org_target.client.get(PROFILE_PATH, headers=_headers(org_target, token))
    assert_envelope_error(response, 401, "MSG-16")


def test_ma_thong_bao_nen_tang_khong_dung_duoc(org_target: ContractTarget) -> None:
    """Mã thông báo không có claim `tenant` (phạm vi nền tảng) → 403 "Bạn không có quyền truy cập chức năng này"."""
    token = sign_token({"sub": "1"})
    response = org_target.client.get(PROFILE_PATH, headers=_headers(org_target, token))
    assert_envelope_error(response, 403, "MSG-30")


def test_thieu_ma_xac_thuc_noi_bo_thi_bi_tu_choi(org_target: ContractTarget) -> None:
    """Có mã thông báo người dùng nhưng thiếu mã xác thực nội bộ → 403."""
    token = sign_token({"sub": "1", "tenant": "minhlong"})
    response = org_target.client.get(PROFILE_PATH, headers={"Authorization": f"Bearer {token}"})
    assert_envelope_error(response, 403, "MSG-30")


def test_nguoi_dung_khong_ton_tai_thi_khong_tim_thay(org_target: ContractTarget) -> None:
    """Mã thông báo hợp lệ nhưng id người dùng không có trong doanh nghiệp → 404."""
    token = sign_token({"sub": "999999", "tenant": "minhlong"})
    response = org_target.client.get(PROFILE_PATH, headers=_headers(org_target, token))
    assert_envelope_error(response, 404, "MSG-32")
