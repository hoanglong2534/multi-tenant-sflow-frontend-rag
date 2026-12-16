"""Rà soát quyền đọc tài liệu tri thức: ba loại phạm vi ở mọi cấp tổ chức, phạm vi trỏ tới đơn vị hay vai trò đã xoá,
đổi phạm vi có hiệu lực ngay, tải tệp gốc ngoài phạm vi không phân biệt được với tài liệu không tồn tại, tài liệu liên
quan khi dịch vụ nhúng lỗi. Mỗi ca viết theo hành vi mong đợi — đỏ là có bug."""

from typing import Any

import pytest

from sflow_rag.llm.embedding import LlmTemporaryError
from tests.audit.conftest import ADMIN, DOCUMENTS, Kit

pytestmark = pytest.mark.audit

RELATED = "/api/t/ai/related-documents"
LEAVE_FORM_ID = 11
"""Mẫu đơn xin nghỉ phép của Minh Long ở BE giả lập."""

POLICY = (
    "Điều 1. Ca làm việc\n"
    "Ca sáng bắt đầu lúc sáu giờ, ca chiều bắt đầu lúc mười bốn giờ, mỗi ca tám tiếng kể cả nghỉ giữa ca.\n"
    "Điều 2. Giao ca\n"
    "Trưởng ca giao ca bằng biên bản ghi số máy đang chạy, sự cố trong ca và việc còn dở cho ca sau.\n"
)

PLANNING_DEPT = 4
"""Phòng Kế hoạch sản xuất — cấp 3; con là Bộ phận Điều độ (cấp 4), cháu là Nhóm Ca sáng (cấp 5)."""

HR_ROLE = 4
"""Vai trò Nhân sự của Minh Long — Chuyên viên nhân sự (người 11) giữ qua chức danh."""

KNOWLEDGE_EDITOR = 12
"""Nhân viên Phòng Kế toán giữ vai trò Biên tập tri thức — có quyền quản lý kho."""

READERS_OF_PLANNING = (5, 8, 9, 10)
"""Người ở Phòng Kế hoạch sản xuất và các đơn vị con, cháu của nó."""

OUTSIDERS_OF_PLANNING = (2, 3, 4, 6, 7, 11)
"""Người ở đơn vị gốc, Khối Sản xuất (cấp trên), Khối Văn phòng và các phòng của khối đó."""

MISSING_ID = 999_999
"""Khoá tài liệu không tồn tại."""


def _upload_indexed(kit: Kit, meta: dict[str, object]) -> int:
    """Tải tệp quy chế ca với phạm vi cho trước, chạy đánh chỉ mục xong; trả khoá tài liệu."""
    status_code, body = kit.upload_bytes("quy-che-ca.txt", POLICY.encode("utf-8"), {"docName": "Quy chế ca", **meta})
    assert status_code == 202, body
    document_id: int = body["data"]["id"]
    kit.drain()
    assert kit.call("GET", f"{DOCUMENTS}/{document_id}")[1]["data"]["status"] == "INDEXED"
    return document_id


def _download(kit: Kit, document_id: int, user: int) -> tuple[int, dict[str, Any]]:
    return kit.call("GET", f"{DOCUMENTS}/{document_id}/file", user)


def _error_shape(response: tuple[int, dict[str, Any]]) -> tuple[int, str | None, str | None]:
    status_code, body = response
    error = body.get("error") or {}
    return status_code, error.get("code"), error.get("message")


# ------------------------------------------------------------------------------------------------------- D01


def test_d01_pham_vi_don_vi_gom_moi_don_vi_con_chau_khong_gom_cap_tren_va_don_vi_ngang(kit: Kit) -> None:
    """Tài liệu của Phòng Kế hoạch sản xuất (cấp 3): người của phòng, Bộ phận Điều độ (cấp 4), Nhóm Ca sáng (cấp 5) tải
    được tệp gốc; người của Khối Sản xuất (cấp trên), đơn vị gốc, Khối Văn phòng thì không; người quản lý kho thì
    được."""
    document_id = _upload_indexed(kit, {"scopeType": "DEPARTMENT", "scopeDeptId": PLANNING_DEPT})
    for user in READERS_OF_PLANNING:
        assert _download(kit, document_id, user)[0] == 200, user
    for user in OUTSIDERS_OF_PLANNING:
        assert _download(kit, document_id, user)[0] != 200, user
    for user in (ADMIN, KNOWLEDGE_EDITOR):
        assert _download(kit, document_id, user)[0] == 200, user


def test_d01_pham_vi_vai_tro_chi_nguoi_giu_vai_tro(kit: Kit) -> None:
    """Tài liệu cho vai trò Nhân sự: chuyên viên nhân sự (giữ vai trò qua chức danh) tải được; trưởng phòng nhân sự
    không giữ vai trò thì không."""
    document_id = _upload_indexed(kit, {"scopeType": "ROLE", "scopeRoleId": HR_ROLE})
    assert _download(kit, document_id, 11)[0] == 200
    assert _download(kit, document_id, 6)[0] != 200


# ------------------------------------------------------------------------------------------------------- D02


def test_d02_pham_vi_tro_toi_don_vi_da_xoa_chi_nguoi_quan_ly_doc_duoc_va_thay_ten_da_xoa(kit: Kit) -> None:
    """Đơn vị của phạm vi bị xoá ở org-service: người thường không ai đọc được (đóng an toàn), người quản lý kho vẫn đọc
    được và thấy phạm vi ghi "Đơn vị đã xoá" để biết phải chọn lại."""
    document_id = _upload_indexed(kit, {"scopeType": "DEPARTMENT", "scopeDeptId": PLANNING_DEPT})
    kit.execute("UPDATE knowledge_documents SET scope_dept_id = 77 WHERE id = %s", (document_id,))
    for user in READERS_OF_PLANNING:
        assert _download(kit, document_id, user)[0] != 200, user
    assert _download(kit, document_id, ADMIN)[0] == 200
    scope = kit.call("GET", f"{DOCUMENTS}/{document_id}")[1]["data"]["scope"]
    assert scope["department"] == {"id": 77, "name": "Đơn vị đã xoá"}


# ------------------------------------------------------------------------------------------------------- D04


def test_d04_thu_hep_roi_mo_rong_pham_vi_co_hieu_luc_ngay_lan_doc_ke_tiep(kit: Kit) -> None:
    """Thu hẹp phạm vi từ toàn doanh nghiệp xuống vai trò Nhân sự: người ngoài mất quyền ngay lần đọc kế tiếp; mở lại
    toàn doanh nghiệp: đọc lại được ngay — phạm vi tài liệu không bị đệm."""
    document_id = _upload_indexed(kit, {})
    scope_path = f"{DOCUMENTS}/{document_id}/scope"
    assert _download(kit, document_id, 6)[0] == 200
    status_code, body = kit.call("PUT", scope_path, json={"scopeType": "ROLE", "scopeRoleId": HR_ROLE})
    assert status_code == 200, body
    assert _download(kit, document_id, 6)[0] != 200
    assert kit.call("PUT", scope_path, json={"scopeType": "ALL"})[0] == 200
    assert _download(kit, document_id, 6)[0] == 200


# ------------------------------------------------------------------------------------------------------- D05


def test_d05_tai_tep_goc_ngoai_pham_vi_giong_het_tai_lieu_khong_ton_tai(kit: Kit) -> None:
    """Người không được đọc tải tệp gốc của tài liệu có thật: phản hồi phải giống hệt khi tải tài liệu không tồn tại
    (mã HTTP, mã câu báo, câu báo) — không lộ sự tồn tại của tài liệu qua khoá dò tuần tự."""
    document_id = _upload_indexed(kit, {"scopeType": "ROLE", "scopeRoleId": HR_ROLE})
    hidden = _error_shape(_download(kit, document_id, 6))
    missing = _error_shape(_download(kit, MISSING_ID, 6))
    assert hidden == missing, (hidden, missing)


def test_d05_nguon_trich_dan_ngoai_pham_vi_giong_het_tai_lieu_khong_ton_tai(kit: Kit) -> None:
    """Kiểm lại nguồn trích dẫn: tài liệu ngoài phạm vi và tài liệu không tồn tại trả cùng một kết quả."""
    document_id = _upload_indexed(kit, {"scopeType": "ROLE", "scopeRoleId": HR_ROLE})
    hidden = kit.call("GET", f"/api/t/ai/sources/{document_id}", 6, params={"generation": 1})
    missing = kit.call("GET", f"/api/t/ai/sources/{MISSING_ID}", 6, params={"generation": 1})
    assert hidden == missing


# ------------------------------------------------------------------------------------------------------- D08


def test_d08_dich_vu_nhung_loi_thi_khoi_tai_lieu_lien_quan_rong_khong_bao_loi(kit: Kit) -> None:
    """Dịch vụ nhúng lỗi khi tìm tài liệu liên quan cho trang soạn đơn: trả danh sách rỗng (khối ẩn đi), không lỗi —
    trang đơn vẫn chạy."""
    _upload_indexed(kit, {})
    kit.embedder.fail_next(LlmTemporaryError("503"))
    status_code, body = kit.call("GET", RELATED, 6, params={"formId": LEAVE_FORM_ID})
    assert (status_code, body.get("data")) == (200, []), body


def test_d08_tai_lieu_lien_quan_toi_da_ba_va_chi_trong_pham_vi(kit: Kit) -> None:
    """Năm tài liệu toàn doanh nghiệp và một tài liệu chỉ cho vai trò Nhân sự: người ngoài vai trò nhận tối đa 3 tài
    liệu, không có tài liệu của vai trò Nhân sự."""
    shared_ids = [_upload_indexed(kit, {"docName": f"Quy chế ca {index}"}) for index in range(5)]
    hidden_id = _upload_indexed(kit, {"docName": "Quy chế ca nhân sự", "scopeType": "ROLE", "scopeRoleId": HR_ROLE})
    status_code, body = kit.call("GET", RELATED, 6, params={"formId": LEAVE_FORM_ID})
    assert status_code == 200, body
    returned = [item["documentId"] for item in body["data"]]
    assert len(returned) <= 3
    assert hidden_id not in returned
    assert set(returned) <= set(shared_ids)
