"""Kiểm câu báo hai ngôn ngữ: chọn ngôn ngữ theo tiêu đề, điền tham số, câu thay thế khi thiếu tham số."""

from datetime import UTC, datetime

from sflow_rag.common.messages import MESSAGES, Language, local_time_message, pick_language, render_message


def test_chon_tieng_anh_khi_tieu_de_bat_dau_bang_en_con_lai_tieng_viet() -> None:
    """`en-US` → tiếng Anh; thiếu tiêu đề, `vi`, ngôn ngữ khác → tiếng Việt."""
    assert pick_language("en-US,en;q=0.9") == Language.EN
    assert pick_language(None) == Language.VI
    assert pick_language("vi") == Language.VI
    assert pick_language("fr") == Language.VI


def test_cau_bao_doanh_nghiep_tam_khoa_dien_ten_doanh_nghiep() -> None:
    """Câu báo doanh nghiệp tạm khoá có tên doanh nghiệp ở cả hai ngôn ngữ."""
    params = {"ten": "Công ty Minh Long"}
    assert "Công ty Minh Long đang tạm khoá" in render_message("MSG-13", Language.VI, params)
    assert "Company Công ty Minh Long is suspended" in render_message("MSG-13", Language.EN, params)


def test_thieu_ten_quyen_thi_dung_cau_khong_cho_dien() -> None:
    """Câu báo thiếu quyền không có tên quyền thì dùng câu ngắn, không để lộ chỗ điền `{quyen}`."""
    assert render_message("MSG-30", Language.VI) == "Bạn không có quyền truy cập chức năng này."


def test_cau_bao_khong_co_ban_thay_the_thi_giu_nguyen_cho_dien() -> None:
    """Câu báo dữ liệu chưa hợp lệ thiếu số ô thì giữ `{n}` thay vì ném lỗi."""
    assert "{n}" in render_message("MSG-58", Language.VI)


def test_moi_cau_bao_co_du_hai_ngon_ngu_va_khong_co_the_html() -> None:
    """Câu báo trong kho đều có tiếng Việt, tiếng Anh, không chứa thẻ HTML."""
    for code, message in MESSAGES.items():
        assert message.vi, code
        assert message.en, code
        assert "<" not in message.vi + message.en, code


def test_cau_bao_cho_tu_thu_lai_neu_gio_theo_gio_viet_nam_dung_dang_tung_ngon_ngu() -> None:
    """Giờ tự thử lại lưu theo UTC được đổi sang giờ Việt Nam: 23:30 UTC ngày 16 là 06:30 sáng ngày 17."""
    retry_at = datetime(2026, 12, 16, 23, 30, tzinfo=UTC)
    params = {"ten_tai_lieu": "Nội quy", "gio_thu_lai": local_time_message(retry_at)}
    assert "lúc 06:30 17/12/2026" in render_message("MSG-138", Language.VI, params)
    assert "at 06:30 2026-12-17" in render_message("MSG-138", Language.EN, params)


def test_ma_chua_co_trong_kho_tra_chinh_ma_khong_nem_loi() -> None:
    """Mã câu báo chưa khai trong kho → trả chính mã, để bộ xử lý lỗi vẫn trả được phản hồi."""
    assert render_message("MSG-999", Language.VI) == "MSG-999"
