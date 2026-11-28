"""Hợp đồng điểm cuối thông số chạy của doanh nghiệp ở platform-service."""

import pytest

from dev.dev_config import get_dev_settings
from sflow_rag.clients.schemas import TenantRuntime
from sflow_rag.config import get_settings
from sflow_rag.security.crypto import decrypt_text
from tests.contract.conftest import ContractTarget, assert_envelope_error

pytestmark = pytest.mark.contract


def _get_runtime(target: ContractTarget, tenant_code: str) -> TenantRuntime:
    response = target.client.get(
        f"/internal/tenants/{tenant_code}/runtime", headers={"X-Internal-Token": target.internal_token}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["error"] is None
    return TenantRuntime.model_validate(body["data"])


def test_thong_so_chay_cua_minh_long_doc_duoc_bang_mo_hinh_cua_rag(platform_target: ContractTarget) -> None:
    """Phản hồi đọc trọn bằng mô hình của rag-service; CSDL và tài khoản đúng quy ước tên `tenant_<mã>`."""
    runtime = _get_runtime(platform_target, "minhlong")
    assert runtime.tenant_code == "minhlong"
    assert runtime.datasource.db_name == "tenant_minhlong"
    assert runtime.datasource.db_user == "tenant_minhlong_app"
    assert runtime.package.ai_enabled is True


def test_mat_khau_csdl_giai_duoc_bang_khoa_dung_chung(platform_target: ContractTarget) -> None:
    """Mật khẩu trả về ở dạng mã hoá và giải được bằng khoá AES dùng chung; với BE giả lập ra đúng mật khẩu dev."""
    runtime = _get_runtime(platform_target, "minhlong")
    password = decrypt_text(runtime.datasource.db_password_encrypted, get_settings().aes_key)
    if platform_target.is_stub:
        assert password == get_dev_settings().tenant_db_password("minhlong")


def test_goi_tat_tro_ly_tra_ai_enabled_false(platform_target: ContractTarget) -> None:
    """An Phát dùng gói Cơ bản nên mô-đun trợ lý tắt, hạn mức lượt hỏi bằng 0."""
    runtime = _get_runtime(platform_target, "anphat")
    assert runtime.package.ai_enabled is False
    assert runtime.package.max_ai_calls_per_month == 0


def test_thieu_ma_xac_thuc_noi_bo_thi_bi_tu_choi(platform_target: ContractTarget) -> None:
    """Đường nội bộ gọi không kèm mã xác thực nội bộ → 403, khuôn bốn khoá."""
    response = platform_target.client.get("/internal/tenants/minhlong/runtime")
    assert_envelope_error(response, 403, "MSG-30")


def test_sai_ma_xac_thuc_noi_bo_thi_bi_tu_choi(platform_target: ContractTarget) -> None:
    """Mã xác thực nội bộ sai cũng bị từ chối như thiếu."""
    response = platform_target.client.get(
        "/internal/tenants/minhlong/runtime", headers={"X-Internal-Token": "doan-bua"}
    )
    assert_envelope_error(response, 403, "MSG-30")


def test_ma_doanh_nghiep_khong_ton_tai_thi_khong_tim_thay(platform_target: ContractTarget) -> None:
    """Mã doanh nghiệp không có → 404 "Không tìm thấy nội dung bạn yêu cầu"."""
    response = platform_target.client.get(
        "/internal/tenants/khongco/runtime", headers={"X-Internal-Token": platform_target.internal_token}
    )
    assert_envelope_error(response, 404, "MSG-32")
