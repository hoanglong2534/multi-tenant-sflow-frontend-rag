"""Hợp đồng các điểm cuối nội bộ mà số liệu đầu trang kho tri thức dùng: mức dùng theo tháng (platform-service), khoá
mô hình riêng đã mã hoá (org-service)."""

import re

import pytest

from sflow_rag.clients.schemas import LlmKeyConfig, TenantUsage
from sflow_rag.config import get_settings
from sflow_rag.security.crypto import decrypt_text
from tests.contract.conftest import ContractTarget, assert_envelope_error

pytestmark = pytest.mark.contract

MONTH = re.compile(r"^\d{4}-\d{2}$")


def _internal(target: ContractTarget) -> dict[str, str]:
    return {"X-Internal-Token": target.internal_token}


def test_muc_dung_thang_hien_tai_doc_duoc_bang_mo_hinh(platform_target: ContractTarget) -> None:
    """Thiếu `month` → tháng hiện tại; các tháng có số liệu mới nhất trước và gồm chính tháng đó khi có số liệu."""
    response = platform_target.client.get("/internal/tenants/minhlong/usage", headers=_internal(platform_target))
    assert response.status_code == 200, response.text
    usage = TenantUsage.model_validate(response.json()["data"])
    assert MONTH.match(usage.month)
    assert usage.months == sorted(usage.months, reverse=True)
    if usage.has_data:
        assert usage.month in usage.months


def test_muc_dung_thang_khong_co_so_lieu_bang_khong(platform_target: ContractTarget) -> None:
    """Tháng chưa có dòng mức dùng → `hasData: false`, các số bằng 0."""
    response = platform_target.client.get(
        "/internal/tenants/minhlong/usage", params={"month": "2001-01"}, headers=_internal(platform_target)
    )
    assert response.status_code == 200, response.text
    usage = TenantUsage.model_validate(response.json()["data"])
    assert (usage.has_data, usage.ai_call_count, usage.knowledge_chunk_count) == (False, 0, 0)


@pytest.mark.parametrize("month", ["2026-13", "10-2026", "abc"])
def test_muc_dung_thang_sai_dinh_dang_bi_tu_choi(platform_target: ContractTarget, month: str) -> None:
    """`month` không đúng dạng `yyyy-MM` → 400 "Dữ liệu gửi lên chưa hợp lệ"."""
    response = platform_target.client.get(
        "/internal/tenants/minhlong/usage", params={"month": month}, headers=_internal(platform_target)
    )
    assert_envelope_error(response, 400, "MSG-58")


def test_khoa_rieng_tra_ban_ma_hoa_giai_duoc_bang_khoa_dung_chung(org_target: ContractTarget) -> None:
    """Doanh nghiệp có khoá riêng: chuỗi mã hoá giải được bằng khoá AES dùng chung, kèm mốc lưu; doanh nghiệp không có
    khoá: cả hai trường rỗng."""
    with_key = org_target.client.get("/internal/tenants/daiviet/settings/llm-key", headers=_internal(org_target))
    assert with_key.status_code == 200, with_key.text
    config = LlmKeyConfig.model_validate(with_key.json()["data"])
    assert config.encrypted_key is not None
    assert config.updated_at is not None
    if org_target.is_stub:
        assert decrypt_text(config.encrypted_key, get_settings().aes_key).startswith("AIza")

    without_key = org_target.client.get("/internal/tenants/minhlong/settings/llm-key", headers=_internal(org_target))
    assert without_key.status_code == 200, without_key.text
    assert LlmKeyConfig.model_validate(without_key.json()["data"]) == LlmKeyConfig(encrypted_key=None, updated_at=None)


def test_khoa_rieng_thieu_ma_xac_thuc_noi_bo_bi_tu_choi(org_target: ContractTarget) -> None:
    """Thiếu mã xác thực nội bộ → 403."""
    response = org_target.client.get("/internal/tenants/daiviet/settings/llm-key")
    assert_envelope_error(response, 403, "MSG-30")
