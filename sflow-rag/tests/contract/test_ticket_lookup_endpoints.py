"""Hợp đồng API đơn công khai mà bốn hàm tra cứu của trợ lý gọi (ticket-service): bốn danh sách, dò mã đơn, chi tiết
đơn. Mọi lời gọi chỉ chuyển tiếp mã thông báo người dùng — không cần mã xác thực nội bộ. Chạy với BE giả lập hoặc
ticket-service thật (`--ticket-url`) trên dữ liệu mẫu của Minh Long.
"""

import pytest

from sflow_rag.clients.schemas import TicketDetailView, TicketListRow
from tests.contract.conftest import ContractTarget, assert_envelope_error, sign_token

pytestmark = pytest.mark.contract

EMPLOYEE = {"sub": "10", "tenant": "minhlong"}
"""Nhân viên chỉ có quyền xem đơn của mình."""

SHIFT_LEAD = {"sub": "9", "tenant": "minhlong"}
"""Trưởng Nhóm Ca sáng."""

ADMIN = {"sub": "1", "tenant": "minhlong"}
"""Quản trị doanh nghiệp."""

LIST_PATHS = ("/api/t/tickets/mine", "/api/t/tickets/assigned", "/api/t/tickets/related")
"""Ba danh sách ai đăng nhập cũng gọi được."""


def _headers(claims: dict[str, str] | None) -> dict[str, str]:
    if claims is None:
        return {}
    return {"Authorization": f"Bearer {sign_token(claims)}"}


@pytest.mark.parametrize("path", LIST_PATHS)
def test_danh_sach_doc_duoc_bang_mo_hinh_va_co_phan_trang(ticket_target: ContractTarget, path: str) -> None:
    """Ba danh sách của chính người gọi: mỗi dòng đọc trọn bằng mô hình của trợ lý; `meta` có tổng số dòng."""
    response = ticket_target.client.get(path, params={"size": 10}, headers=_headers(SHIFT_LEAD))
    assert response.status_code == 200, response.text
    body = response.json()
    rows = [TicketListRow.model_validate(item) for item in body["data"]]
    assert body["meta"]["totalElements"] >= len(rows)


def test_danh_sach_cua_toi_loc_trang_thai_lap(ticket_target: ContractTarget) -> None:
    """Tham số trạng thái lặp: chỉ trả đơn ở các trạng thái đã chọn."""
    wanted = ["APPROVED", "REJECTED"]
    params: dict[str, str | int | list[str]] = {"status": wanted, "size": 10, "sort": "submittedAt,desc"}
    response = ticket_target.client.get("/api/t/tickets/mine", params=params, headers=_headers(EMPLOYEE))
    assert response.status_code == 200, response.text
    statuses = {TicketListRow.model_validate(item).status for item in response.json()["data"]}
    assert statuses <= {"APPROVED", "REJECTED"}
    assert statuses


def test_don_cua_don_vi_cho_truong_nhom_va_tu_choi_nhan_vien(ticket_target: ContractTarget) -> None:
    """Trưởng nhóm đọc được đơn của đơn vị mình; nhân viên không có quyền xem đơn đơn vị → 403."""
    lead = ticket_target.client.get("/api/t/tickets/department", headers=_headers(SHIFT_LEAD))
    assert lead.status_code == 200, lead.text
    assert [TicketListRow.model_validate(item) for item in lead.json()["data"]]
    employee = ticket_target.client.get("/api/t/tickets/department", headers=_headers(EMPLOYEE))
    assert_envelope_error(employee, 403, "MSG-30")


def test_toan_bo_don_chi_cho_nguoi_xem_moi_don_va_tim_theo_ma(ticket_target: ContractTarget) -> None:
    """Quản trị dò mã đơn bằng `q` trong danh sách toàn bộ đơn và thấy đúng dòng; nhân viên gọi danh sách này → 403."""
    params: dict[str, str | int] = {"q": "NGHI_PHEP-202609-0007", "size": 5}
    admin = ticket_target.client.get("/api/t/tickets", params=params, headers=_headers(ADMIN))
    assert admin.status_code == 200, admin.text
    codes = [TicketListRow.model_validate(item).ticket_code for item in admin.json()["data"]]
    assert "NGHI_PHEP-202609-0007" in codes
    employee = ticket_target.client.get("/api/t/tickets", params=params, headers=_headers(EMPLOYEE))
    assert_envelope_error(employee, 403, "MSG-30")


def test_chi_tiet_don_doc_duoc_va_ngoai_pham_vi_la_khong_tim_thay(ticket_target: ContractTarget) -> None:
    """Chi tiết đơn của chính mình đọc trọn bằng mô hình; đơn của giám đốc với nhân viên → 404 như đơn không tồn tại."""
    own = ticket_target.client.get("/api/t/tickets/2", headers=_headers(EMPLOYEE))
    assert own.status_code == 200, own.text
    detail = TicketDetailView.model_validate(own.json()["data"])
    assert detail.ticket_code == "MUA_SAM-202610-0001"
    assert detail.form.category is not None
    assert detail.steps
    hidden = ticket_target.client.get("/api/t/tickets/9", headers=_headers(EMPLOYEE))
    assert_envelope_error(hidden, 404, "MSG-32")
    missing = ticket_target.client.get("/api/t/tickets/999999", headers=_headers(EMPLOYEE))
    assert_envelope_error(missing, 404, "MSG-32")


def test_thieu_ma_thong_bao_thi_het_phien(ticket_target: ContractTarget) -> None:
    """Gọi danh sách đơn không kèm mã thông báo → 401."""
    response = ticket_target.client.get("/api/t/tickets/mine", headers=_headers(None))
    assert_envelope_error(response, 401, "MSG-16")
