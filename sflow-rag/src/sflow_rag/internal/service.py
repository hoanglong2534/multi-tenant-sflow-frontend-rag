"""Nghiệp vụ của các điểm cuối nội bộ: xuất dữ liệu cá nhân của một người (phiên và tin nhắn hỏi đáp), ẩn danh (xoá mọi
phiên hỏi đáp của người đó) và tổng dung lượng tệp tri thức.

Service Java gọi tới đã tự kiểm quyền người thao tác — ở đây không kiểm lại quyền. Ẩn danh giữ nguyên nhật ký mức dùng
(chỉ có khoá người dùng, số token) và người tải tài liệu lên (tên lấy từ org-service nên tự thành tên đã ẩn danh).
"""

from collections.abc import Mapping, Sequence

from sflow_rag.chat import repository as chat_repository
from sflow_rag.clients.schemas import TenantRuntime
from sflow_rag.common.messages import Language, Message, localized
from sflow_rag.context import AppContext
from sflow_rag.internal.schemas import AnonymizeResult, PersonalData, PersonalDataSection, StorageTotal
from sflow_rag.knowledge import repository as knowledge_repository

MODULE_NAME = "assistant"
"""Tên mô-đun trong bản xuất dữ liệu cá nhân."""

SECTION_TITLES: dict[str, Message] = {
    "chatSessions": Message("Phiên hỏi đáp trợ lý", "Assistant chat sessions"),
    "chatMessages": Message("Tin nhắn hỏi đáp", "Assistant chat messages"),
}
"""Tên các phần của bản xuất theo ngôn ngữ."""


def export_personal_data(context: AppContext, tenant: TenantRuntime, user_id: int, language: Language) -> PersonalData:
    """Phiên và tin nhắn hỏi đáp của một người; người chưa từng hỏi thì hai phần rỗng."""
    with context.pools.connection(tenant) as connection:
        sessions = chat_repository.sessions_of_user(connection, user_id)
        messages = chat_repository.messages_of_user(connection, user_id)
    session_rows = [
        {"id": item.id, "title": item.title, "createdAt": item.created_at, "updatedAt": item.updated_at}
        for item in sessions
    ]
    message_rows = [
        {
            "sessionId": item.session_id,
            "senderType": item.sender_type,
            "content": item.content,
            "createdAt": item.created_at,
            "rating": item.rating,
        }
        for item in messages
    ]
    return PersonalData(
        module=MODULE_NAME,
        sections=[_section("chatSessions", session_rows, language), _section("chatMessages", message_rows, language)],
    )


def anonymize(context: AppContext, tenant: TenantRuntime, user_id: int) -> AnonymizeResult:
    """Xoá mọi phiên hỏi đáp của một người — nội dung câu hỏi có thể chứa thông tin cá nhân."""
    with context.pools.connection(tenant) as connection:
        deleted_sessions, deleted_messages = chat_repository.delete_sessions_of_user(connection, user_id)
    return AnonymizeResult(deleted_sessions=deleted_sessions, deleted_messages=deleted_messages)


def knowledge_storage(context: AppContext, tenant: TenantRuntime) -> StorageTotal:
    """Tổng dung lượng tệp tri thức của doanh nghiệp."""
    with context.pools.connection(tenant) as connection:
        return StorageTotal(total_bytes=knowledge_repository.knowledge_bytes(connection))


def _section(key: str, rows: Sequence[Mapping[str, object]], language: Language) -> PersonalDataSection:
    return PersonalDataSection(
        key=key, title=localized(SECTION_TITLES, key, language), rows=[dict(row) for row in rows]
    )
