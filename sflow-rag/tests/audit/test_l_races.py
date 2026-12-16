"""Rà soát đua dữ liệu: hai thao tác trên cùng một phiên hay một tài liệu chạy cùng lúc không trả 500 và để lại trạng
thái cuối nhất quán; câu hỏi đang chờ mô hình không giữ kết nối CSDL của doanh nghiệp. Mỗi ca viết theo hành vi mong
đợi — đỏ là có bug."""

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest

from sflow_rag.config import get_settings
from sflow_rag.llm.chat import ChatReply, ChatTurn, FunctionOptions
from sflow_rag.llm.fake import FakeChatProvider
from sflow_rag.tenancy.pools import ACQUIRE_TIMEOUT_SECONDS
from tests.audit.conftest import DOCUMENTS, Kit, resolver_with

pytestmark = pytest.mark.audit

SESSIONS = "/api/t/ai/sessions"
ROUNDS = 6
"""Số lần lặp mỗi cặp thao tác — đua dữ liệu không lộ ra ở mọi lần."""

POLICY = "Điều 1. Giờ làm việc\nNhân viên làm việc từ tám giờ sáng đến năm giờ chiều, nghỉ trưa một tiếng.\n"


Request = tuple[str, str, dict[str, Any] | None]
"""Một lời gọi: phương thức, đường dẫn, thân JSON."""


def _together(kit: Kit, *requests: Request) -> list[int]:
    """Gửi các lời gọi cùng lúc; trả mã HTTP theo thứ tự lời gọi."""
    with ThreadPoolExecutor(max_workers=len(requests)) as pool:
        futures = [pool.submit(kit.call, method, path, json=body) for method, path, body in requests]
        return [future.result()[0] for future in futures]


def _session_with_answer(kit: Kit) -> tuple[int, int]:
    """Một phiên có một câu hỏi đã được trả lời; trả khoá phiên và khoá câu trả lời."""
    _, created = kit.call("POST", SESSIONS)
    session_id: int = created["data"]["id"]
    status_code, asked = kit.call("POST", f"{SESSIONS}/{session_id}/messages", json={"question": "Giờ làm việc?"})
    assert status_code == 200, asked
    answer_id: int = asked["data"]["answer"]["id"]
    return session_id, answer_id


def test_l02_doi_ten_va_xoa_phien_cung_luc(kit: Kit) -> None:
    """Đổi tên và xoá cùng lúc: đổi tên 200 hoặc 404, xoá 200; cuối cùng phiên không còn."""
    for _ in range(ROUNDS):
        session_id, _ = _session_with_answer(kit)
        rename, delete = _together(
            kit, ("PUT", f"{SESSIONS}/{session_id}", {"title": "Tên mới"}), ("DELETE", f"{SESSIONS}/{session_id}", None)
        )
        assert rename in (200, 404)
        assert delete == 200
        assert kit.rows("SELECT COUNT(*) FROM chat_messages WHERE session_id = %s", (session_id,))[0][0] == 0


def test_l02_danh_gia_va_xoa_phien_cung_luc(kit: Kit) -> None:
    """Đánh giá câu trả lời và xoá phiên cùng lúc: đánh giá 200 hoặc 404, xoá 200, không tin nhắn mồ côi."""
    for _ in range(ROUNDS):
        session_id, answer_id = _session_with_answer(kit)
        rate, delete = _together(
            kit,
            ("PUT", f"/api/t/ai/messages/{answer_id}/rating", {"rating": "HELPFUL"}),
            ("DELETE", f"{SESSIONS}/{session_id}", None),
        )
        assert rate in (200, 404)
        assert delete == 200
        assert kit.rows("SELECT COUNT(*) FROM chat_messages WHERE session_id = %s", (session_id,))[0][0] == 0


def test_l02_doi_pham_vi_va_xoa_tai_lieu_cung_luc(kit: Kit) -> None:
    """Đổi phạm vi và xoá tài liệu cùng lúc: đổi phạm vi 200 hoặc 404, xoá 200; tài liệu và đoạn không còn."""
    for round_number in range(ROUNDS):
        status_code, body = kit.upload_bytes(f"gio-lam-{round_number}.txt", POLICY.encode("utf-8"))
        assert status_code == 202, body
        document_id: int = body["data"]["id"]
        kit.drain()
        scope = {"scopeType": "ALL", "departmentIds": [], "roleIds": []}
        update, delete = _together(
            kit, ("PUT", f"{DOCUMENTS}/{document_id}/scope", scope), ("DELETE", f"{DOCUMENTS}/{document_id}", None)
        )
        assert update in (200, 404)
        assert delete == 200
        assert kit.rows("SELECT COUNT(*) FROM knowledge_documents WHERE id = %s", (document_id,))[0][0] == 0


WAIT_LIMIT_SECONDS = 30.0
"""Chờ tối đa chừng này cho mỗi bước của ca — quá thì ca đỏ thay vì treo."""


class _WaitingChat(FakeChatProvider):
    """Mô hình giả chậm: báo đã bắt đầu soạn câu trả lời rồi chờ ca kiểm cho phép trả lời."""

    def __init__(self) -> None:
        super().__init__()
        self.started = threading.Semaphore(0)
        """Mỗi câu hỏi đang được soạn cộng một."""
        self.release = threading.Event()
        """Bật lên thì mọi câu hỏi đang chờ được trả lời."""

    def answer(
        self,
        system: str,
        history: list[ChatTurn],
        prompt: str,
        functions: FunctionOptions | None = None,
        *,
        deadline: float | None = None,
    ) -> ChatReply:
        self.started.release()
        self.release.wait(timeout=WAIT_LIMIT_SECONDS)
        return super().answer(system, history, prompt, functions, deadline=deadline)


def test_l03_cau_hoi_dang_cho_mo_hinh_khong_giu_ket_noi_cua_doanh_nghiep(
    kit: Kit, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Số câu hỏi đang chờ mô hình bằng đúng số kết nối CSDL của doanh nghiệp: người khác vẫn mở được danh sách phiên
    ngay, không chờ hết hạn lấy kết nối rồi nhận "Không kết nối được tới dữ liệu doanh nghiệp"; các câu hỏi sau đó vẫn
    được trả lời."""
    waiting = get_settings().tenant_pool_max_size
    session_ids = []
    for _ in range(waiting):
        _, created = kit.call("POST", SESSIONS)
        session_ids.append(created["data"]["id"])
    chat = _WaitingChat()
    monkeypatch.setattr(kit.context.models, "resolve", resolver_with(kit, chat))
    question = {"question": "Giờ làm việc thế nào?"}
    with ThreadPoolExecutor(max_workers=waiting) as pool:
        asks = [pool.submit(kit.call, "POST", f"{SESSIONS}/{sid}/messages", json=question) for sid in session_ids]
        try:
            all_started = all(chat.started.acquire(timeout=WAIT_LIMIT_SECONDS) for _ in range(waiting))
            listed_at = time.monotonic()
            list_status, listed = kit.call("GET", SESSIONS)
            list_seconds = time.monotonic() - listed_at
        finally:
            chat.release.set()
        ask_statuses = [future.result()[0] for future in asks]
    assert all_started
    assert list_status == 200, listed
    assert list_seconds < ACQUIRE_TIMEOUT_SECONDS
    assert ask_statuses == [200] * waiting
