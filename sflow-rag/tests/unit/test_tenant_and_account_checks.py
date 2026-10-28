"""Kiểm trạng thái doanh nghiệp, mô-đun trợ lý của gói, trạng thái tài khoản và quyền — các hàm thuần."""

from datetime import date

import pytest

from sflow_rag.clients.schemas import AccessProfile, TenantRuntime, TenantStatus, UserStatus
from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language
from sflow_rag.security.guards import check_account, require_any_permission
from sflow_rag.tenancy.registry import check_serving, require_assistant_module

TODAY = date(2026, 10, 28)


def _runtime(
    status: TenantStatus = TenantStatus.ACTIVE, *, ai: bool = True, start: str = "2026-01-01", end: str = "2027-12-31"
) -> TenantRuntime:
    return TenantRuntime.model_validate(
        {
            "tenantCode": "minhlong",
            "tenantName": "Minh Long",
            "status": status,
            "effectiveDate": start,
            "expireDate": end,
            "datasource": {
                "host": "h",
                "port": 5432,
                "dbName": "tenant_minhlong",
                "dbUser": "u",
                "dbPasswordEncrypted": "x",
            },
            "package": {
                "packageCode": "ADVANCED",
                "packageName": "Nâng cao",
                "aiEnabled": ai,
                "maxAiCallsPerMonth": 500,
                "maxKnowledgeChunks": 5000,
                "storageLimitGb": 5,
            },
        }
    )


def _profile(
    status: UserStatus = UserStatus.ACTIVE, *, must_change: bool = False, permissions: list[str] | None = None
) -> AccessProfile:
    return AccessProfile(
        user_id=1,
        full_name="A",
        status=status,
        must_change_password=must_change,
        language="vi",
        department_id=1,
        department_chain=[1],
        role_ids=[1],
        permissions=permissions or ["KNOWLEDGE_QUERY"],
        managed_department_ids=[],
    )


def _code(error: pytest.ExceptionInfo[AppError]) -> tuple[int, str]:
    return error.value.status_code, error.value.code


def test_doanh_nghiep_dang_hoat_dong_trong_thoi_han_thi_qua() -> None:
    """Đang hoạt động, hôm nay nằm trong thời hạn → không chặn."""
    check_serving(_runtime(), TODAY)


@pytest.mark.parametrize(
    ("runtime", "expected"),
    [
        (_runtime(TenantStatus.SUSPENDED), (403, "MSG-13")),
        (_runtime(TenantStatus.TERMINATED), (403, "MSG-15")),
        (_runtime(TenantStatus.EXPIRED), (403, "MSG-14")),
        (_runtime(end="2026-10-27"), (403, "MSG-14")),
        (_runtime(start="2026-11-01"), (403, "MSG-18")),
        (_runtime(TenantStatus.PROVISIONING), (403, "MSG-30")),
    ],
)
def test_doanh_nghiep_khong_con_phuc_vu_bi_chan_dung_cau_bao(runtime: TenantRuntime, expected: tuple[int, str]) -> None:
    """Tạm khoá, chấm dứt, hết hạn (kể cả còn ghi đang hoạt động mà quá ngày), chưa tới ngày, đang khởi tạo."""
    with pytest.raises(AppError) as caught:
        check_serving(runtime, TODAY)
    assert _code(caught) == expected


def test_het_han_dien_ngay_het_han_dang_viet_nam() -> None:
    """Câu báo hết hạn có ngày theo dạng ngày/tháng/năm."""
    with pytest.raises(AppError) as caught:
        check_serving(_runtime(end="2026-06-30"), TODAY)
    assert caught.value.params["ngay"] == "30/06/2026"


def test_goi_tat_tro_ly_thi_chan_va_neu_ten_mo_dun() -> None:
    """Gói không bật trợ lý → 403 nêu tên mô-đun theo ngôn ngữ người gọi."""
    with pytest.raises(AppError) as caught:
        require_assistant_module(_runtime(ai=False), Language.EN)
    assert _code(caught) == (403, "MSG-31")
    assert caught.value.params == {"mo_dun": "AI assistant"}


@pytest.mark.parametrize(
    ("profile", "expected"),
    [
        (_profile(UserStatus.LOCKED), (403, "MSG-12")),
        (_profile(UserStatus.INACTIVE), (401, "MSG-16")),
        (_profile(must_change=True), (403, "MSG-30")),
    ],
)
def test_tai_khoan_khoa_ngung_hay_phai_doi_mat_khau_bi_chan(profile: AccessProfile, expected: tuple[int, str]) -> None:
    """Bị khoá → báo tài khoản đang bị khoá; đã ngừng → hết phiên; phải đổi mật khẩu → không có quyền."""
    with pytest.raises(AppError) as caught:
        check_account(profile)
    assert _code(caught) == expected


def test_thieu_quyen_thi_chan_va_neu_ten_quyen_nghiep_vu() -> None:
    """Người chỉ có quyền hỏi đáp gọi chức năng quản lý kho → 403 kèm tên quyền "Quản lý tài liệu tri thức"."""
    with pytest.raises(AppError) as caught:
        require_any_permission(_profile(), ("KNOWLEDGE_MANAGE",), Language.VI)
    assert _code(caught) == (403, "MSG-30")
    assert caught.value.params == {"quyen": "Quản lý tài liệu tri thức"}


def test_co_mot_trong_cac_quyen_la_du() -> None:
    """Danh sách quyền là "một trong các quyền" — có quyền hỏi đáp là qua."""
    require_any_permission(_profile(), ("KNOWLEDGE_MANAGE", "KNOWLEDGE_QUERY"), Language.VI)
