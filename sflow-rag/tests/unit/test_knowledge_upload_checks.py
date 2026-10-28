"""Các bước kiểm trước khi nhận một tài liệu tri thức — không cần CSDL: thông tin đi kèm, tên tệp, đơn vị / vai trò
còn tồn tại, hạn mức dung lượng, trần số đoạn."""

import json

import pytest

from sflow_rag.clients.schemas import Directory, DirectoryDepartment, DirectoryRole, TenantPackage
from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language, render_message
from sflow_rag.knowledge.quota import BYTES_PER_GB, check_chunk_room, check_storage
from sflow_rag.knowledge.schemas import ScopeType
from sflow_rag.knowledge.service import clean_file_name, missing_scope_targets, parse_meta

ADVANCED = TenantPackage(
    package_code="ADVANCED",
    package_name="Nâng cao",
    ai_enabled=True,
    max_ai_calls_per_month=500,
    max_knowledge_chunks=5000,
    storage_limit_gb=5,
)
"""Gói Nâng cao như dữ liệu mẫu: 5 GB, 5.000 đoạn."""

UNLIMITED = ADVANCED.model_copy(update={"max_knowledge_chunks": None, "storage_limit_gb": None})


def _fields(meta: dict[str, object] | str) -> dict[str, str]:
    """Lỗi từng ô khi đọc `meta`: tên ô → khoá câu báo."""
    text = meta if isinstance(meta, str) else json.dumps(meta)
    with pytest.raises(AppError) as caught:
        parse_meta(text)
    assert caught.value.status_code == 400
    assert caught.value.code == "MSG-58"
    return {problem.key: problem.message_key for problem in caught.value.fields}


def test_thong_tin_hop_le_bo_khoang_trang_va_mac_dinh_toan_doanh_nghiep() -> None:
    """Tên bỏ khoảng trắng hai đầu; không khai phạm vi thì toàn doanh nghiệp."""
    meta = parse_meta('{"docName": "  Quy chế nghỉ phép  "}')
    assert meta.doc_name == "Quy chế nghỉ phép"
    assert meta.scope_type is ScopeType.ALL
    assert meta.description is None


@pytest.mark.parametrize(
    ("meta", "expected"),
    [
        ("không phải JSON", {"meta": "json"}),
        ("[1, 2]", {"meta": "json"}),
        ({}, {"docName": "required"}),
        ({"docName": "  ab  "}, {"docName": "min_length"}),
        ({"docName": "x" * 256}, {"docName": "max_length"}),
        ({"docName": "Quy chế", "description": "x" * 1001}, {"description": "max_length"}),
        ({"docName": "Quy chế", "scopeType": "TEAM"}, {"scopeType": "invalid"}),
        ({"docName": "Quy chế", "scopeType": "DEPARTMENT"}, {"scopeDeptId": "required"}),
        (
            {"docName": "Quy chế", "scopeType": "ROLE", "scopeDeptId": 3},
            {"scopeRoleId": "required", "scopeDeptId": "not_allowed"},
        ),
        ({"docName": "Quy chế", "scopeRoleId": 4}, {"scopeRoleId": "not_allowed"}),
    ],
)
def test_thong_tin_sai_bao_dung_o_va_dung_loi(meta: dict[str, object] | str, expected: dict[str, str]) -> None:
    """JSON hỏng, thiếu tên, tên quá ngắn / dài, mô tả quá dài, phạm vi lạ, phạm vi thiếu hay thừa đơn vị / vai trò:
    400 "Dữ liệu gửi lên chưa hợp lệ" kèm đúng ô."""
    assert _fields(meta) == expected


def test_don_vi_va_vai_tro_khong_con_ton_tai_phai_chon_lai() -> None:
    """Đơn vị, vai trò org-service không còn biết → ô tương ứng báo "Không còn tồn tại"."""
    directory = Directory(
        departments=[DirectoryDepartment(id=3, name="Khối Văn phòng", parent_id=1)],
        roles=[DirectoryRole(id=4, name="Nhân sự")],
        users=[],
    )
    known = parse_meta('{"docName": "Quy chế", "scopeType": "DEPARTMENT", "scopeDeptId": 3}')
    gone_department = parse_meta('{"docName": "Quy chế", "scopeType": "DEPARTMENT", "scopeDeptId": 99}')
    gone_role = parse_meta('{"docName": "Quy chế", "scopeType": "ROLE", "scopeRoleId": 98}')
    assert missing_scope_targets(known, directory) == []
    assert [problem.key for problem in missing_scope_targets(gone_department, directory)] == ["scopeDeptId"]
    assert [problem.key for problem in missing_scope_targets(gone_role, directory)] == ["scopeRoleId"]


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("C:\\fakepath\\Quy chế nghỉ phép.pdf", "Quy chế nghỉ phép.pdf"),
        ("../../etc/passwd.txt", "passwd.txt"),
        ("  Báo cáo.docx  ", "Báo cáo.docx"),
    ],
)
def test_ten_tep_chi_giu_ten_bo_phan_thu_muc(raw: str, expected: str) -> None:
    """Trình duyệt hay công cụ gửi kèm đường dẫn → chỉ giữ tên tệp."""
    assert clean_file_name(raw) == expected


def test_ten_tep_qua_dai_cat_phan_truoc_duoi() -> None:
    """Tên dài hơn 255 ký tự bị cắt nhưng vẫn giữ đuôi."""
    name = clean_file_name("a" * 300 + ".xlsx")
    assert len(name) == 255
    assert name.endswith(".xlsx")


def test_dung_luong_vua_du_thi_nhan_vuot_thi_429_neu_dung_luong_da_dung() -> None:
    """Đã dùng 4,99 GB của gói 5 GB: tệp vừa khít nhận được; lớn hơn 1 byte → 429 kèm tên gói, hạn mức, đã dùng."""
    used = 5 * BYTES_PER_GB - 10 * 1024 * 1024
    check_storage(ADVANCED, used, 10 * 1024 * 1024)
    with pytest.raises(AppError) as caught:
        check_storage(ADVANCED, used, 10 * 1024 * 1024 + 1)
    assert (caught.value.status_code, caught.value.code) == (429, "MSG-41")
    vietnamese = render_message("MSG-41", Language.VI, caught.value.params)
    english = render_message("MSG-41", Language.EN, caught.value.params)
    assert "Gói Nâng cao cho phép 5 GB" in vietnamese
    assert "đã dùng 4,99 GB" in vietnamese
    assert "has used 4.99 GB" in english


def test_kho_cham_tran_so_doan_thi_429_cau_bao_co_so_lieu() -> None:
    """Đã dùng 4.999 đoạn còn nhận; đủ 5.000 → 429, câu báo nêu số đã dùng / trần và tên gói (không có tên tài liệu
    vì tài liệu chưa được chia đoạn)."""
    check_chunk_room(ADVANCED, 4999)
    with pytest.raises(AppError) as caught:
        check_chunk_room(ADVANCED, 5000)
    assert (caught.value.status_code, caught.value.code) == (429, "MSG-121")
    vietnamese = render_message("MSG-121", Language.VI, caught.value.params)
    assert "5000/5000 đoạn của gói Nâng cao" in vietnamese
    assert "{" not in vietnamese
    assert "5000/5000 chunks" in render_message("MSG-121", Language.EN, caught.value.params)


def test_goi_khong_gioi_han_khong_bao_gio_chan() -> None:
    """Hạn mức `null` là không giới hạn."""
    check_storage(UNLIMITED, 10**15, 10**12)
    check_chunk_room(UNLIMITED, 10**9)
