"""Hợp đồng các điểm cuối nội bộ mà việc tải tài liệu tri thức, hàng đợi và bước đánh chỉ mục dùng: tên theo id
(org-service), dung lượng tệp đính kèm (ticket-service), danh sách doanh nghiệp có trợ lý và ghi số đoạn tri thức
(platform-service).
"""

import pytest
from pydantic import TypeAdapter

from sflow_rag.clients.schemas import AttachmentStorage, Directory, KnowledgeChunkUsage, TenantRef
from tests.contract.conftest import ContractTarget, assert_envelope_error, sign_token, user_headers

pytestmark = pytest.mark.contract

DIRECTORY_PATH = "/internal/directory"
ATTACHMENTS_PATH = "/internal/storage/ticket-attachments"
TENANTS_PATH = "/internal/tenants"
TOO_MANY_IDS = 201
"""Quá trần 200 id mỗi loại của một lần hỏi tên."""

MINHLONG_ADMIN = {"sub": "1", "tenant": "minhlong"}


def test_ten_theo_id_doc_duoc_bang_mo_hinh_va_bo_qua_id_khong_ton_tai(org_target: ContractTarget) -> None:
    """Hỏi tên đơn vị 1, vai trò 1, người 1 kèm một id không có: đọc trọn bằng mô hình, id lạ không có trong kết quả."""
    params: dict[str, list[int]] = {"departmentIds": [1, 999999], "roleIds": [1], "userIds": [1, 999999]}
    headers = user_headers(org_target, sign_token(MINHLONG_ADMIN))
    response = org_target.client.get(DIRECTORY_PATH, params=params, headers=headers)
    assert response.status_code == 200, response.text
    directory = Directory.model_validate(response.json()["data"])
    assert [item.id for item in directory.departments] == [1]
    assert [item.id for item in directory.roles] == [1]
    assert [item.id for item in directory.users] == [1]
    assert directory.department_name(1)
    assert directory.user_name(999999) is None


def test_ten_theo_id_qua_200_id_mot_loai_bi_tu_choi(org_target: ContractTarget) -> None:
    """Hỏi 201 đơn vị một lần → 400 "Dữ liệu gửi lên chưa hợp lệ"."""
    params = {"departmentIds": list(range(1, TOO_MANY_IDS + 1))}
    headers = user_headers(org_target, sign_token(MINHLONG_ADMIN))
    response = org_target.client.get(DIRECTORY_PATH, params=params, headers=headers)
    assert_envelope_error(response, 400, "MSG-58")


def test_ten_theo_id_thieu_ma_thong_bao_nguoi_dung_thi_het_phien(org_target: ContractTarget) -> None:
    """Không chuyển tiếp mã thông báo của người dùng → 401."""
    response = org_target.client.get(DIRECTORY_PATH, params={"userIds": [1]}, headers=user_headers(org_target, None))
    assert_envelope_error(response, 401, "MSG-16")


def test_dung_luong_tep_dinh_kem_la_so_byte_khong_am(ticket_target: ContractTarget) -> None:
    """Dung lượng tệp đính kèm đơn của doanh nghiệp người gọi đọc được bằng mô hình."""
    headers = user_headers(ticket_target, sign_token(MINHLONG_ADMIN))
    response = ticket_target.client.get(ATTACHMENTS_PATH, headers=headers)
    assert response.status_code == 200, response.text
    assert AttachmentStorage.model_validate(response.json()["data"]).total_bytes >= 0


def test_dung_luong_tep_dinh_kem_thieu_ma_xac_thuc_noi_bo_bi_tu_choi(ticket_target: ContractTarget) -> None:
    """Có mã thông báo người dùng nhưng thiếu mã xác thực nội bộ → 403."""
    headers = {"Authorization": f"Bearer {sign_token(MINHLONG_ADMIN)}"}
    assert_envelope_error(ticket_target.client.get(ATTACHMENTS_PATH, headers=headers), 403, "MSG-30")


def test_danh_sach_doanh_nghiep_co_tro_ly(platform_target: ContractTarget) -> None:
    """Danh sách đọc được bằng mô hình; với dữ liệu mẫu: có Minh Long, Đại Việt, không có An Phát (gói không có trợ
    lý) và các doanh nghiệp tạm khoá, hết hạn, chưa tới ngày hiệu lực."""
    headers = {"X-Internal-Token": platform_target.internal_token}
    response = platform_target.client.get(TENANTS_PATH, params={"aiEnabled": "true"}, headers=headers)
    assert response.status_code == 200, response.text
    codes = [item.tenant_code for item in TypeAdapter(list[TenantRef]).validate_python(response.json()["data"])]
    if platform_target.is_stub:
        assert sorted(codes) == ["daiviet", "minhlong"]


def test_danh_sach_doanh_nghiep_thieu_ma_xac_thuc_noi_bo_bi_tu_choi(platform_target: ContractTarget) -> None:
    """Thiếu mã xác thực nội bộ → 403."""
    response = platform_target.client.get(TENANTS_PATH, params={"aiEnabled": "true"})
    assert_envelope_error(response, 403, "MSG-30")


def test_ghi_so_doan_tri_thuc_tra_thang_va_so_vua_ghi(platform_target: ContractTarget) -> None:
    """Ghi tổng số đoạn đang dùng của Minh Long: phản hồi đọc được bằng mô hình, đúng số vừa ghi."""
    headers = {"X-Internal-Token": platform_target.internal_token}
    path = "/internal/tenants/minhlong/usage/knowledge-chunks"
    response = platform_target.client.put(path, json={"count": 3180}, headers=headers)
    assert response.status_code == 200, response.text
    assert KnowledgeChunkUsage.model_validate(response.json()["data"]).count == 3180


def test_ghi_so_doan_tri_thuc_thieu_ma_xac_thuc_noi_bo_bi_tu_choi(platform_target: ContractTarget) -> None:
    """Thiếu mã xác thực nội bộ → 403."""
    response = platform_target.client.put("/internal/tenants/minhlong/usage/knowledge-chunks", json={"count": 1})
    assert_envelope_error(response, 403, "MSG-30")
