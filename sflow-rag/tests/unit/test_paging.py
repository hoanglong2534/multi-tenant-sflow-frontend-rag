"""Kiểm phân trang: trang đếm từ 0, cỡ trang 1–100, sắp xếp chỉ theo trường cho phép."""

import pytest

from sflow_rag.common.errors import AppError
from sflow_rag.common.paging import SortDirection, SortOrder, page_meta, parse_page_request

ALLOWED = {"docName", "createdAt"}
DEFAULT_SORT = [SortOrder("createdAt", SortDirection.DESC)]


def test_tham_so_hop_le_duoc_giu_va_tinh_dung_vi_tri_bat_dau() -> None:
    """Trang 2, 50 dòng mỗi trang → bỏ qua 100 dòng; sắp theo tên tăng dần."""
    request = parse_page_request(2, 50, ["docName,asc"], ALLOWED, DEFAULT_SORT)
    assert request.offset == 100
    assert request.sort == [SortOrder("docName", SortDirection.ASC)]


def test_khong_gui_sap_xep_thi_dung_mac_dinh_va_thieu_chieu_thi_tang_dan() -> None:
    """Không có `sort` → mặc định của danh sách; `sort=docName` không ghi chiều → tăng dần."""
    assert parse_page_request(0, 20, None, ALLOWED, DEFAULT_SORT).sort == DEFAULT_SORT
    assert parse_page_request(0, 20, ["docName"], ALLOWED, DEFAULT_SORT).sort[0].direction == SortDirection.ASC


@pytest.mark.parametrize(
    ("page", "size", "sort", "bad_field"),
    [
        (-1, 20, None, "page"),
        (1_000_001, 20, None, "page"),
        (0, 0, None, "size"),
        (0, 101, None, "size"),
        (0, 20, ["password,asc"], "sort"),
        (0, 20, ["docName,len"], "sort"),
    ],
)
def test_tham_so_sai_bi_tu_choi_400_neu_dung_o(page: int, size: int, sort: list[str] | None, bad_field: str) -> None:
    """Trang âm hoặc quá một triệu, cỡ trang ngoài 1–100, trường sắp xếp lạ hay chiều sai → 400 nêu đúng ô."""
    with pytest.raises(AppError) as caught:
        parse_page_request(page, size, sort, ALLOWED, DEFAULT_SORT)
    assert caught.value.status_code == 400
    assert [problem.key for problem in caught.value.fields] == [bad_field]


def test_meta_tinh_tong_so_trang_lam_tron_len() -> None:
    """45 dòng, 20 dòng mỗi trang → 3 trang."""
    meta = page_meta(parse_page_request(1, 20, None, ALLOWED, DEFAULT_SORT), 45)
    assert meta.model_dump(mode="json") == {
        "page": 1,
        "size": 20,
        "totalElements": 45,
        "totalPages": 3,
        "sort": "createdAt,desc",
    }


def test_meta_sort_la_chuoi_noi_cac_cap_bang_cham_phay() -> None:
    """`meta.sort` là chuỗi như kiểu trang của giao diện; nhiều cặp nối bằng `;`."""
    request = parse_page_request(0, 20, ["docName,asc", "createdAt,desc"], {"docName", "createdAt"}, DEFAULT_SORT)
    assert page_meta(request, 0).sort == "docName,asc;createdAt,desc"
