"""Kiểm dữ liệu mẫu và cách BE giả lập tính hồ sơ quyền — chuỗi đơn vị, vai trò theo chức danh, trưởng đơn vị."""

from datetime import date

import pytest

from dev.be_stub.builders import build_access_profile, department_chain, effective_status
from dev.be_stub.seed import MAX_ORG_LEVELS, SeedTenant, load_seed
from sflow_rag.clients.schemas import TenantStatus


def test_ba_doanh_nghiep_mau_dung_goi_va_so_cap_to_chuc() -> None:
    """An Phát gói Cơ bản tắt trợ lý, 3 cấp; Minh Long Nâng cao đủ 5 cấp; Đại Việt Doanh nghiệp 4 cấp."""
    seed = load_seed()
    expected = {"anphat": ("BASIC", False, 3), "minhlong": ("ADVANCED", True, 5), "daiviet": ("ENTERPRISE", True, 4)}
    for code, (package_code, ai_enabled, level_count) in expected.items():
        tenant = seed.tenants[code]
        assert tenant.package_code == package_code
        assert seed.packages[package_code].ai_enabled is ai_enabled
        assert max(department.level_order for department in tenant.departments) == level_count
    assert len(seed.tenants["minhlong"].org_levels) == MAX_ORG_LEVELS


def test_danh_muc_co_du_38_quyen_va_quan_tri_giu_du_ca_38() -> None:
    """Vai trò quản trị doanh nghiệp giữ đủ 38 quyền; Quản lý 16, Nhân viên 7."""
    seed = load_seed()
    assert len(set(seed.catalog.permissions)) == 38
    counts = {role.code: len(role.permissions) for role in seed.catalog.template_roles}
    assert counts == {"TENANT_ADMIN": 38, "MANAGER": 16, "STAFF": 7}


def test_moi_doanh_nghiep_co_dung_mot_quan_tri_va_mot_don_vi_goc() -> None:
    """Mỗi doanh nghiệp có một đơn vị gốc ở cấp 1 và ít nhất một người giữ vai trò quản trị."""
    seed = load_seed()
    for tenant in seed.tenants.values():
        roots = [department for department in tenant.departments if department.parent_id is None]
        assert len(roots) == 1
        admin_profile = build_access_profile(seed, tenant, 1)
        assert admin_profile is not None
        assert len(admin_profile.permissions) == 38


def test_chuoi_don_vi_cua_truong_ca_minh_long_di_du_5_cap_len_goc() -> None:
    """Người ở Nhóm Ca sáng có chuỗi 8 → 7 → 4 → 2 → 1 — đọc được tài liệu gắn bất kỳ đơn vị cấp trên nào."""
    tenant = load_seed().tenants["minhlong"]
    assert department_chain(tenant, 8) == [8, 7, 4, 2, 1]
    assert department_chain(tenant, None) == []


def test_vai_tro_la_gan_truc_tiep_hop_voi_vai_tro_theo_chuc_danh() -> None:
    """Nhân viên kế toán Minh Long: chức danh cho vai trò Nhân viên, gán thêm Biên tập tri thức → quản lý được kho."""
    seed = load_seed()
    profile = build_access_profile(seed, seed.tenants["minhlong"], 12)
    assert profile is not None
    assert profile.role_ids == [3, 5]
    assert "KNOWLEDGE_MANAGE" in profile.permissions


def test_chuyen_vien_nhan_su_co_vai_tro_nhan_su_tu_chuc_danh() -> None:
    """Chuyên viên nhân sự Minh Long không gán trực tiếp vai trò nào mà vẫn có vai trò Nhân sự nhờ chức danh."""
    seed = load_seed()
    profile = build_access_profile(seed, seed.tenants["minhlong"], 11)
    assert profile is not None
    assert profile.role_ids == [3, 4]
    assert "USER_VIEW" in profile.permissions


def test_truong_don_vi_thay_dung_cac_don_vi_minh_phu_trach() -> None:
    """Trưởng phòng CNTT An Phát phụ trách cả phòng lẫn nhóm con của phòng."""
    seed = load_seed()
    profile = build_access_profile(seed, seed.tenants["anphat"], 12)
    assert profile is not None
    assert profile.managed_department_ids == [5, 6]


def test_nguoi_dung_khong_ton_tai_thi_khong_co_ho_so() -> None:
    """Id không có trong dữ liệu mẫu thì không dựng hồ sơ."""
    seed = load_seed()
    assert build_access_profile(seed, seed.tenants["daiviet"], 999) is None


def test_qua_ngay_het_han_thi_trang_thai_tra_ra_la_het_han() -> None:
    """Doanh nghiệp đang hoạt động mà đã quá ngày hết hạn thì trả trạng thái hết hạn."""
    tenant = load_seed().tenants["minhlong"]
    assert effective_status(tenant, tenant.expire_date) == TenantStatus.ACTIVE
    assert effective_status(tenant, date(2027, 9, 1)) == TenantStatus.EXPIRED


def test_du_lieu_mau_sai_cap_thi_bao_loi_ro_don_vi() -> None:
    """Đơn vị con đặt sai cấp so với đơn vị cha thì báo lỗi nêu đúng doanh nghiệp và id."""
    raw = load_seed().tenants["anphat"].model_dump(by_alias=True)
    raw["departments"][5]["levelOrder"] = 2
    with pytest.raises(ValueError, match="anphat: đơn vị 6 phải ở cấp 3"):
        SeedTenant.model_validate(raw)
