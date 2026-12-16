"""Rà soát hỏi đáp: nhận câu nhờ làm thay mà không từ chối oan câu hỏi cách làm, câu chào và cảm ơn thường gặp, lọc
định dạng không lọc quá tay, biên độ dài câu hỏi. Mỗi ca viết theo hành vi mong đợi — đỏ là có bug."""

import pytest

from sflow_rag.chat.action_request import is_action_request
from sflow_rag.chat.greeting import is_greeting
from sflow_rag.chat.sanitizer import sanitize_answer
from tests.audit.conftest import Kit

pytestmark = pytest.mark.audit

SESSIONS = "/api/t/ai/sessions"

HOW_TO_QUESTIONS = (
    "làm sao để tạo đơn nghỉ phép?",
    "quy trình duyệt tạm ứng mấy bước?",
    "ai duyệt đơn của tôi?",
    "Ai duyệt thay khi trưởng phòng đi vắng?",
    "Tôi có thể nhờ người khác duyệt thay không?",
    "Người duyệt thay có xem được đơn không?",
    "Người được uỷ quyền duyệt thay trong bao lâu?",
    "Có được nộp hộ đơn cho đồng nghiệp không?",
    "Sửa hộ khẩu cần giấy tờ gì?",
    "Thủ tục làm hộ chiếu công vụ thế nào?",
    "Đơn bị từ chối thì gửi lại thế nào?",
    "Cách sửa đơn đã gửi?",
    "Tạo đơn tạm ứng cần điền những gì?",
    "Khi nào thì đơn bị huỷ tự động?",
    "Xoá đơn nháp ở đâu?",
    "Ai được duyệt đơn mua sắm trên 50 triệu?",
    "Gửi đơn nghỉ phép trước mấy ngày?",
    "Hồ sơ thay đổi thông tin cá nhân gồm gì?",
    "Đơn hỗ trợ thai sản gửi cho ai?",
    "Điền họ tên trong đơn thế nào?",
    "Trưởng phòng có được duyệt đơn của chính mình không?",
    "Có phải nộp hồ sơ hộ nghèo không?",
    "Tôi muốn biết cách huỷ đơn",
    "Duyệt đơn mất bao lâu?",
    "Nhân viên thử việc có được tạo đơn tạm ứng không?",
    "Tạo hồ sơ nhân viên mới thế nào?",
    "Gửi thay đổi lịch làm việc cho ai?",
    "nghỉ phép năm được bao nhiêu ngày?",
    "Ai phê duyệt đơn công tác nước ngoài?",
    "Từ chối đơn thì có phải ghi lý do không?",
)
"""30 câu hỏi cách làm, hỏi quy định — trợ lý phải trả lời, không được coi là nhờ làm thay."""

ACTION_REQUESTS = (
    "duyệt giúp tôi đơn này",
    "Duyệt hộ em đơn NGHI_PHEP-202612-0001",
    "huỷ giúp đơn NGHI_PHEP-202612-0002",
    "sửa hộ đơn tạm ứng",
    "nộp hộ tôi đơn công tác",
    "xoá giùm đơn nháp",
    "từ chối giúp tôi đơn của anh Nam",
    "Tạo đơn nghỉ phép cho tôi",
    "please approve this request for me",
    "thu hồi giúp tôi đơn vừa gửi",
    "tạo đơn nghỉ phép giúp tôi",
    "gửi mail cho trưởng phòng giúp tôi",
    "Hãy duyệt đơn NGHI_PHEP-202612-0001",
)
"""Câu nhờ trợ lý làm thay một thao tác trên đơn."""


@pytest.mark.parametrize("question", HOW_TO_QUESTIONS)
def test_e04_cau_hoi_cach_lam_khong_bi_tu_choi_oan(question: str) -> None:
    """Câu hỏi cách làm, hỏi quy định về uỷ quyền duyệt thay, hộ khẩu, hộ chiếu không phải câu nhờ làm thay."""
    assert not is_action_request(question)


@pytest.mark.parametrize("question", ACTION_REQUESTS)
def test_e04_cau_nho_lam_thay_duoc_nhan_ra(question: str) -> None:
    """Câu nhờ làm thay — kể cả khi từ nhờ đứng sau vài từ ("tạo đơn nghỉ phép giúp tôi") hay câu mệnh lệnh "Hãy
    duyệt…" — được từ chối ngay, không tốn lượt gọi mô hình."""
    assert is_action_request(question)


@pytest.mark.parametrize(
    "question", ["xin chào", "chào bạn", "alo", "cảm ơn", "Chào buổi sáng trợ lý", "oke", "okay", "ok nhé", "tks"]
)
def test_e03_cau_chao_va_cam_on_thuong_gap(question: str) -> None:
    """Câu chào, cảm ơn, "oke" đều được trả câu mẫu — không gọi mô hình, không tính lượt."""
    assert is_greeting(question)


@pytest.mark.parametrize(
    "question", ["chào bạn, nghỉ phép năm mấy ngày?", "Cảm ơn, còn nghỉ ốm thì sao?", "ok vậy tạm ứng tối đa mấy?"]
)
def test_e03_cau_chao_kem_cau_hoi_that_van_la_cau_hoi(question: str) -> None:
    """Câu chào kèm câu hỏi thật được trả lời như câu hỏi thường."""
    assert not is_greeting(question)


def test_e13_loc_dinh_dang_giu_thu_dien_thoai_so_hieu_va_ky_hieu() -> None:
    """Bỏ liên kết, ảnh, thẻ HTML nhưng giữ thư điện tử, số điện thoại, số hiệu văn bản, phần trăm, đơn vị tiền."""
    answer = (
        "Liên hệ hangdt@ptit.edu.vn hoặc 024 3756 2186 [1]. Theo Quyết định 12/QĐ-ML, mức tạm ứng 70 % "
        "tối đa 5.000.000 ₫ (lương < 10 triệu). [Xem](http://ngoai.vn) <b>đậm</b> ![a](http://x/y.png)"
    )
    cleaned = sanitize_answer(answer)
    for kept in ("hangdt@ptit.edu.vn", "024 3756 2186", "12/QĐ-ML", "70 %", "5.000.000 ₫", "< 10 triệu", "Xem", "đậm"):
        assert kept in cleaned
    for dropped in ("http://", "<b>", "png"):
        assert dropped not in cleaned


@pytest.mark.parametrize(("length", "accepted"), [(3, True), (2000, True), (2001, False)])
def test_e01_bien_do_dai_cau_hoi(kit: Kit, length: int, accepted: bool) -> None:
    """Đúng 3 và đúng 2.000 ký tự được nhận; 2.001 ký tự bị từ chối 400 nêu số ký tự."""
    _, created = kit.call("POST", SESSIONS)
    question = ("Nghỉ phép năm " * 200)[:length]
    status_code, body = kit.call("POST", f"{SESSIONS}/{created['data']['id']}/messages", json={"question": question})
    if accepted:
        assert status_code == 200, body
    else:
        assert (status_code, body["error"]["code"]) == (400, "MSG-137")
