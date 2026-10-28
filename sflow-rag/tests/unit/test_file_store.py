"""Kho tệp tri thức trên đĩa: mỗi doanh nghiệp một thư mục, tên tệp do máy chủ sinh, không ghi được ra ngoài."""

from pathlib import Path

import pytest

from sflow_rag.storage.file_store import FileStore


def test_luu_vao_thu_muc_cua_doanh_nghiep_ten_sinh_ngau_nhien_doc_lai_dung(tmp_path: Path) -> None:
    """Đường dẫn trả về là tương đối, dạng `tenant_<mã>/knowledge/<tên>.pdf`; đọc lại đúng nội dung; không còn tệp
    tạm."""
    store = FileStore(tmp_path)
    relative = store.save("minhlong", b"%PDF-1.7 noi dung", ".PDF")
    assert relative.startswith("tenant_minhlong/knowledge/")
    assert relative.endswith(".pdf")
    assert store.read(relative) == b"%PDF-1.7 noi dung"
    assert not list(tmp_path.rglob("*.tmp"))


def test_hai_lan_luu_cung_noi_dung_ra_hai_tep_khac_nhau(tmp_path: Path) -> None:
    """Tên do máy chủ sinh, không trùng nhau dù nội dung giống nhau."""
    store = FileStore(tmp_path)
    assert store.save("minhlong", b"x", ".txt") != store.save("minhlong", b"x", ".txt")


def test_xoa_tep_khong_con_cung_khong_loi(tmp_path: Path) -> None:
    """Xoá hai lần: lần sau không báo lỗi."""
    store = FileStore(tmp_path)
    relative = store.save("daiviet", b"x", ".txt")
    store.delete(relative)
    store.delete(relative)
    assert not store.path_of(relative).exists()


@pytest.mark.parametrize("relative", ["../ngoai.txt", "tenant_minhlong/../../ngoai.txt"])
def test_duong_dan_tro_ra_ngoai_thu_muc_goc_bi_tu_choi(tmp_path: Path, relative: str) -> None:
    """Đường dẫn trong CSDL bị sửa để trỏ ra ngoài thư mục gốc → không đọc, không xoá."""
    with pytest.raises(ValueError, match="ngoài thư mục gốc"):
        FileStore(tmp_path / "goc").path_of(relative)


@pytest.mark.parametrize("tenant_code", ["", "../minhlong", "MinhLong", "minh long"])
def test_ma_doanh_nghiep_la_khong_dung_lam_thu_muc(tmp_path: Path, tenant_code: str) -> None:
    """Mã doanh nghiệp rỗng, có ký tự lạ → từ chối trước khi ghép vào đường dẫn."""
    with pytest.raises(ValueError, match="Mã doanh nghiệp"):
        FileStore(tmp_path).save(tenant_code, b"x", ".txt")
