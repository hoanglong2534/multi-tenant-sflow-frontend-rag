"""Sửa số trích dẫn trỏ nhầm đoạn: giữ dấu đúng, đổi dấu nhầm sang đoạn chứa ý, không đụng khi không chắc."""

import pytest

from sflow_rag.retrieval.citation_support import align_citations, support

LEAVE = "Người lao động làm đủ 12 tháng được nghỉ hằng năm 14 ngày làm việc, hưởng nguyên lương."
SENIORITY = "Cứ đủ 5 năm làm việc cho công ty thì số ngày nghỉ hằng năm được tăng thêm 1 ngày."
BONUS = "Thưởng tháng thứ 13 bằng một tháng lương cơ bản, chi trước Tết Nguyên đán."
CHUNKS = [LEAVE, SENIORITY, BONUS]


def test_dau_dung_doan_giu_nguyen() -> None:
    """Mỗi ý trỏ đúng đoạn chứa nó — không đổi gì."""
    text = "Bạn được nghỉ 14 ngày làm việc mỗi năm [1]. Cứ đủ 5 năm được thêm 1 ngày [2]."
    assert align_citations(text, CHUNKS) == text


def test_dau_tro_nham_doi_sang_doan_chua_y() -> None:
    """Ý thưởng tháng 13 nằm ở đoạn 3 nhưng ghi [1] → đổi thành [3]; ý thâm niên ghi [3] → đổi thành [2]."""
    text = "Thưởng tháng thứ 13 bằng một tháng lương cơ bản [1]. Đủ 5 năm làm việc được tăng thêm 1 ngày nghỉ [3]."
    expected = "Thưởng tháng thứ 13 bằng một tháng lương cơ bản [3]. Đủ 5 năm làm việc được tăng thêm 1 ngày nghỉ [2]."
    assert align_citations(text, CHUNKS) == expected


def test_cum_dau_co_mot_dau_dung_thi_giu_ca_cum() -> None:
    """Ý ghép hai đoạn ghi [1][2]: đoạn 1 chứa ý — giữ nguyên cả cụm."""
    text = "Được nghỉ 14 ngày làm việc hằng năm, hưởng nguyên lương [1][2]."
    assert align_citations(text, CHUNKS) == text


def test_khong_doan_nao_chua_ro_thi_giu_nguyen() -> None:
    """Ý viết lại hẳn bằng lời khác, không đoạn nào đạt ngưỡng — không đoán, giữ dấu của mô hình."""
    text = "Chính sách này khá hào phóng so với mặt bằng chung [2]."
    assert align_citations(text, CHUNKS) == text


def test_con_so_khong_co_trong_doan_lam_giam_muc_chua() -> None:
    """Cùng từ ngữ nhưng con số không có trong đoạn → mức chứa giảm một nửa."""
    words = {"nghi", "hang", "nam", "ngay", "lam", "viec", "14"}
    assert support("nghỉ hằng năm 14 ngày làm việc", words, {"14"}) == 1.0
    assert support("nghỉ hằng năm 20 ngày làm việc", words, {"14"}) == pytest.approx(0.5 * 6 / 7)


def test_y_qua_ngan_va_dau_ngoai_khoang_giu_nguyen() -> None:
    """Ý dưới 3 từ không đủ căn cứ để đổi số; gạch đầu dòng đủ từ vẫn được sửa; dấu ngoài số đoạn để hậu kiểm bỏ sau."""
    assert align_citations("Ý thứ nhất [2]. Ý thứ hai [1].", CHUNKS) == "Ý thứ nhất [2]. Ý thứ hai [1]."
    assert (
        align_citations("- Thưởng tháng thứ 13: một tháng lương [1]", CHUNKS)
        == "- Thưởng tháng thứ 13: một tháng lương [3]"
    )
    assert align_citations("Nghỉ 14 ngày [9].", CHUNKS) == "Nghỉ 14 ngày [9]."
    assert align_citations("Nghỉ 14 ngày [1].", []) == "Nghỉ 14 ngày [1]."
