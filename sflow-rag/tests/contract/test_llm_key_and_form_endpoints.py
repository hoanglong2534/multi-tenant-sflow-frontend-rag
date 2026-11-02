"""Hợp đồng các điểm cuối của service Java mà trang khoá riêng và khối tài liệu liên quan dùng: lưu, gỡ khoá riêng
(org-service), ghi nhật ký hoạt động (org-service), cấu trúc mẫu đơn đang dùng (ticket-service)."""

from collections.abc import Iterator

import pytest

from dev.be_stub import app as stub_app
from sflow_rag.clients.schemas import AuditLogCreated, FormStructure, LlmKeyConfig
from sflow_rag.config import get_settings
from sflow_rag.security.crypto import encrypt_text
from tests.contract.conftest import ContractTarget, assert_envelope_error, sign_token

pytestmark = pytest.mark.contract

KEY_PATH = "/internal/tenants/minhlong/settings/llm-key"
AUDIT_PATH = "/internal/tenants/minhlong/audit-logs"
LEAVE_FORM_ID = 11
"""Mẫu đơn xin nghỉ phép của Minh Long, lĩnh vực Nhân sự."""

TRIP_FORM_ID = 14
"""Mẫu đơn đi công tác của Minh Long — chưa phân loại."""


@pytest.fixture(autouse=True)
def clean_stub() -> Iterator[None]:
    """Mỗi ca: BE giả lập về khoá riêng, nhật ký của dữ liệu mẫu."""
    stub_app.LLM_KEY_OVERRIDES.clear()
    stub_app.AUDIT_LOGS.clear()
    yield
    stub_app.LLM_KEY_OVERRIDES.clear()
    stub_app.AUDIT_LOGS.clear()


def _internal(target: ContractTarget) -> dict[str, str]:
    return {"X-Internal-Token": target.internal_token}


def test_luu_roi_go_khoa_rieng(org_target: ContractTarget) -> None:
    """Lưu bản mã hoá → trả lại đúng chuỗi kèm mốc lưu, đọc lại thấy chuỗi đó; gỡ → `data: null`, đọc lại rỗng."""
    encrypted = encrypt_text("AIzaKhoaThuHopDong0000000000000000000", get_settings().aes_key)
    saved = org_target.client.put(KEY_PATH, json={"encryptedKey": encrypted}, headers=_internal(org_target))
    assert saved.status_code == 200, saved.text
    config = LlmKeyConfig.model_validate(saved.json()["data"])
    assert config.encrypted_key == encrypted
    assert config.updated_at is not None
    read_back = org_target.client.get(KEY_PATH, headers=_internal(org_target))
    assert LlmKeyConfig.model_validate(read_back.json()["data"]).encrypted_key == encrypted

    removed = org_target.client.delete(KEY_PATH, headers=_internal(org_target))
    assert removed.status_code == 200, removed.text
    assert removed.json()["data"] is None
    after = org_target.client.get(KEY_PATH, headers=_internal(org_target))
    assert LlmKeyConfig.model_validate(after.json()["data"]).encrypted_key is None


@pytest.mark.parametrize("body", [{}, {"encryptedKey": ""}, {"encryptedKey": "x" * 501}])
def test_luu_khoa_rieng_sai_dang_bi_tu_choi(org_target: ContractTarget, body: dict[str, str]) -> None:
    """Thiếu chuỗi, chuỗi rỗng, chuỗi dài hơn cột lưu → 400."""
    response = org_target.client.put(KEY_PATH, json=body, headers=_internal(org_target))
    assert_envelope_error(response, 400, "MSG-58")


def test_luu_khoa_rieng_thieu_ma_xac_thuc_noi_bo_bi_tu_choi(org_target: ContractTarget) -> None:
    """Thiếu mã xác thực nội bộ → 403, khoá không đổi."""
    response = org_target.client.put(KEY_PATH, json={"encryptedKey": "abc"})
    assert_envelope_error(response, 403, "MSG-30")


def test_ghi_nhat_ky_hoat_dong(org_target: ContractTarget) -> None:
    """Ghi một dòng đổi khoá → 201 kèm khoá dòng; người thao tác được để trống khi hệ thống tự phát hiện khoá hỏng."""
    body = {
        "actorUserId": 1,
        "action": "LLM_KEY_CHANGE",
        "targetType": "TENANT_SETTINGS",
        "targetId": "1",
        "detail": "Đặt khoá riêng",
        "ipAddress": "203.113.10.5",
    }
    created = org_target.client.post(AUDIT_PATH, json=body, headers=_internal(org_target))
    assert created.status_code == 201, created.text
    AuditLogCreated.model_validate(created.json()["data"])
    system = {**body, "actorUserId": None, "action": "LLM_KEY_INVALID", "ipAddress": None}
    assert org_target.client.post(AUDIT_PATH, json=system, headers=_internal(org_target)).status_code == 201


def test_ghi_nhat_ky_loai_thao_tac_khac_bi_tu_choi(org_target: ContractTarget) -> None:
    """Loại thao tác ngoài hai loại về khoá riêng → 400."""
    body = {
        "actorUserId": 1,
        "action": "USER_LOCK",
        "targetType": "USER",
        "targetId": "5",
        "detail": "Khoá tài khoản",
        "ipAddress": None,
    }
    response = org_target.client.post(AUDIT_PATH, json=body, headers=_internal(org_target))
    assert_envelope_error(response, 400, "MSG-58")


def test_cau_truc_mau_don_doc_duoc_bang_mo_hinh(ticket_target: ContractTarget) -> None:
    """Mẫu đơn có lĩnh vực và mẫu đơn chưa phân loại đều đọc được; lĩnh vực `null` khi chưa phân loại."""
    headers = {"Authorization": f"Bearer {sign_token({'sub': '10', 'tenant': 'minhlong'})}"}
    leave = ticket_target.client.get(f"/api/t/tickets/form-catalog/{LEAVE_FORM_ID}", headers=headers)
    assert leave.status_code == 200, leave.text
    form = FormStructure.model_validate(leave.json()["data"])
    assert form.form_code == "NGHI_PHEP"
    assert form.category is not None
    trip = ticket_target.client.get(f"/api/t/tickets/form-catalog/{TRIP_FORM_ID}", headers=headers)
    assert FormStructure.model_validate(trip.json()["data"]).category is None


def test_cau_truc_mau_don_khong_co_la_khong_tim_thay(ticket_target: ContractTarget) -> None:
    """Khoá mẫu đơn không có → 404; thiếu mã thông báo → 401."""
    headers = {"Authorization": f"Bearer {sign_token({'sub': '10', 'tenant': 'minhlong'})}"}
    missing = ticket_target.client.get("/api/t/tickets/form-catalog/9999", headers=headers)
    assert_envelope_error(missing, 404, "MSG-32")
    anonymous = ticket_target.client.get(f"/api/t/tickets/form-catalog/{LEAVE_FORM_ID}")
    assert_envelope_error(anonymous, 401, "MSG-16")
