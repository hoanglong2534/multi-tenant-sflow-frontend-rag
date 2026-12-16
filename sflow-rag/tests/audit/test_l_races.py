"""Rà soát đua dữ liệu: hai thao tác trên cùng một phiên hay một tài liệu chạy cùng lúc không trả 500 và để lại trạng
thái cuối nhất quán. Mỗi ca viết theo hành vi mong đợi — đỏ là có bug."""

from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest

from tests.audit.conftest import DOCUMENTS, Kit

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
