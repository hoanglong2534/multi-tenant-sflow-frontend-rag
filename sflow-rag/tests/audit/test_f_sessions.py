"""Rà soát phiên và lịch sử hỏi đáp: tìm theo từ khoá trong cả câu hỏi lẫn câu trả lời, xoá phiên khi câu trả lời
đang soạn, tiêu đề tự đặt từ câu hỏi dài. Mỗi ca viết theo hành vi mong đợi — đỏ là có bug."""

import threading
from dataclasses import replace
from typing import Any

import pytest

from sflow_rag.chat.ask import TITLE_MAX_CHARS
from sflow_rag.llm.chat import ChatReply, ChatTurn, FunctionOptions
from sflow_rag.llm.fake import FakeChatProvider
from sflow_rag.llm.keys import ModelSet
from tests.audit.conftest import Kit

pytestmark = pytest.mark.audit

SESSIONS = "/api/t/ai/sessions"


def _new_session(kit: Kit) -> int:
    status_code, body = kit.call("POST", SESSIONS)
    assert status_code == 201, body
    session_id: int = body["data"]["id"]
    return session_id


def _ask(kit: Kit, session_id: int, question: str) -> tuple[int, dict[str, Any]]:
    return kit.call("POST", f"{SESSIONS}/{session_id}/messages", json={"question": question})


def test_f05_tim_theo_tu_khoa_xet_ca_cau_tra_loi(kit: Kit) -> None:
    """Từ khoá chỉ có trong câu trả lời của trợ lý vẫn tìm ra phiên — tiêu chí lịch sử hỏi đáp: "phiên có câu hỏi hoặc
    câu trả lời chứa từ đó"."""
    policy = "Điều 3. Hoàn tạm ứng\nNgười nhận tạm ứng hoàn tiền chậm nhất vào ngày quyết toán cuối tháng.\n"
    status_code, body = kit.upload_bytes("tam-ung.txt", policy.encode("utf-8"), {"docName": "Quy chế tạm ứng"})
    assert status_code == 202, body
    kit.drain()
    session_id = _new_session(kit)
    status_code, asked = _ask(kit, session_id, "Hoàn tạm ứng chậm nhất khi nào?")
    assert status_code == 200, asked
    assert "quyết toán" in asked["data"]["answer"]["content"]
    status_code, found = kit.call("GET", SESSIONS, params={"q": "quyet toan"})
    assert status_code == 200, found
    assert [row["id"] for row in found["data"]] == [session_id]


class _DeletingChat(FakeChatProvider):
    """Mô hình giả: trong lúc soạn câu trả lời thì một luồng khác xoá phiên đang hỏi (như người dùng xoá ở thẻ khác)."""

    def __init__(self, kit: Kit, session_id: int) -> None:
        super().__init__()
        self.deleter = threading.Thread(
            target=kit.execute, args=("DELETE FROM chat_sessions WHERE id = %s", (session_id,)), daemon=True
        )

    def answer(
        self, system: str, history: list[ChatTurn], prompt: str, functions: FunctionOptions | None = None
    ) -> ChatReply:
        self.deleter.start()
        self.deleter.join(timeout=DELETE_HEAD_START_SECONDS)
        return super().answer(system, history, prompt, functions)


DELETE_HEAD_START_SECONDS = 1.0
"""Thời gian chờ lệnh xoá chạy trước khi mô hình giả trả lời; lệnh xoá có thể phải chờ giao dịch của lượt hỏi."""


def test_f03_xoa_phien_khi_cau_tra_loi_dang_soan_khong_loi_500_khong_mo_coi(
    kit: Kit, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Phiên bị xoá trong lúc mô hình đang soạn: lượt hỏi trả 200 (xoá chờ câu trả lời ghi xong) hoặc 404 như phiên
    không còn — không bao giờ 500; xoá xong thì không còn tin nhắn mồ côi nào của phiên."""
    session_id = _new_session(kit)
    chat = _DeletingChat(kit, session_id)
    monkeypatch.setattr(kit.context.models, "resolve", _resolver_with(kit, chat))
    status_code, body = _ask(kit, session_id, "Nghỉ phép năm được mấy ngày?")
    chat.deleter.join(timeout=30)
    assert not chat.deleter.is_alive()
    assert status_code in (200, 404), body
    assert kit.rows("SELECT COUNT(*) FROM chat_messages WHERE session_id = %s", (session_id,))[0][0] == 0
    assert kit.rows("SELECT COUNT(*) FROM chat_sessions WHERE id = %s", (session_id,))[0][0] == 0


def _resolver_with(kit: Kit, chat: FakeChatProvider) -> Any:
    """Bộ chọn mô hình trả mô hình giả cho trước, giữ nguyên bộ nhúng của doanh nghiệp."""
    original = kit.context.models.resolve

    def resolve(tenant_code: str) -> ModelSet:
        return replace(original(tenant_code), chat_model=chat)

    return resolve


def test_f01_tieu_de_tu_cau_hoi_dai_duoc_cat_gon_co_dau_ba_cham(kit: Kit) -> None:
    """Câu hỏi dài hơn tiêu đề tối đa: tiêu đề cắt ở giới hạn, kết thúc bằng "…", không dính xuống dòng."""
    session_id = _new_session(kit)
    question = "Quy định về nghỉ phép năm\ncủa nhân viên " + "thử việc và chính thức " * 20
    assert _ask(kit, session_id, question)[0] == 200
    _, sessions = kit.call("GET", SESSIONS)
    title = next(row["title"] for row in sessions["data"] if row["id"] == session_id)
    assert len(title) <= TITLE_MAX_CHARS
    assert title.endswith("…")
    assert "\n" not in title
