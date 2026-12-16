"""Nghiệp vụ phiên hỏi đáp: danh sách phiên kèm hạn mức, mở, đổi tên, xoá phiên, đọc tin nhắn, đánh giá câu trả lời,
kiểm lại nguồn trích dẫn.

Mọi thao tác chỉ trên phiên của chính người gọi; phiên của người khác trả "không tìm thấy" như phiên không có.
"""

from dataclasses import dataclass
from datetime import date

from sflow_rag.chat import quota, repository
from sflow_rag.chat.repository import SessionLock, SessionRecord, SessionSummary
from sflow_rag.chat.schemas import (
    AnswerKind,
    ChatMessage,
    ChatQuota,
    ChatSessionRow,
    MessageRating,
    SenderType,
    SourceAvailability,
)
from sflow_rag.chat.snapshot import to_message
from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.errors import FieldProblem, bad_request, not_found
from sflow_rag.common.paging import PageMeta, PageRequest, page_meta
from sflow_rag.context import AppContext
from sflow_rag.security.reader_scope import reader_scope
from sflow_rag.tenancy.pools import TenantConnection

UNAVAILABLE_SOURCE = SourceAvailability(available=False, scope_type=None, scope_name=None, file_name=None)
"""Kết quả kiểm lại nguồn khi không mở được — giống hệt nhau cho mọi lý do, không để lộ tài liệu còn tồn tại."""


@dataclass(frozen=True)
class SessionPage:
    """Một trang danh sách phiên kèm hạn mức lượt hỏi."""

    rows: list[ChatSessionRow]
    meta: PageMeta
    quota: ChatQuota


def own_session(
    connection: TenantConnection, session_id: int, user_id: int, lock: SessionLock = SessionLock.SHARE
) -> SessionRecord:
    """Phiên của chính người gọi, giữ khoá dòng phiên tới hết giao dịch — phiên không thể bị xoá giữa lúc kiểm và lúc
    ghi (trước đây phiên bị xoá xen giữa thì đổi tên, đánh giá trả 500).

    Raises:
        AppError: 404 khi phiên không có, của người khác hoặc vừa bị xoá.
    """
    session = repository.lock_session(connection, session_id, lock)
    if session is None or session.user_id != user_id:
        raise not_found()
    return session


def list_sessions(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    q: str | None,
    from_date: date | None,
    to_date: date | None,
    page: PageRequest,
) -> SessionPage:
    """Các phiên của người gọi, cập nhật gần nhất trước, kèm hạn mức lượt hỏi."""
    keyword = q.strip() if q is not None and q.strip() else None
    with context.pools.connection(tenant) as connection:
        summaries, total = repository.list_sessions(connection, profile.user_id, keyword, from_date, to_date, page)
        chat_quota = quota.build_quota(context, tenant, connection, reader_scope(profile))
    return SessionPage(rows=[_to_row(item) for item in summaries], meta=page_meta(page, total), quota=chat_quota)


def create_session(context: AppContext, tenant: TenantRuntime, profile: AccessProfile) -> ChatSessionRow:
    """Mở một phiên rỗng."""
    with context.pools.connection(tenant) as connection:
        session = repository.create_session(connection, profile.user_id)
        return _to_row(repository.find_session_summary(connection, session.id))


def rename_session(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, session_id: int, title: str
) -> ChatSessionRow:
    """Đổi tiêu đề phiên của người gọi."""
    with context.pools.connection(tenant) as connection:
        own_session(connection, session_id, profile.user_id)
        repository.rename_session(connection, session_id, title)
        return _to_row(repository.find_session_summary(connection, session_id))


def delete_session(context: AppContext, tenant: TenantRuntime, profile: AccessProfile, session_id: int) -> None:
    """Xoá phiên của người gọi cùng mọi tin nhắn."""
    with context.pools.connection(tenant) as connection:
        own_session(connection, session_id, profile.user_id, SessionLock.DELETE)
        repository.delete_session(connection, session_id)


def list_messages(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    session_id: int,
    page: PageRequest,
) -> tuple[list[ChatMessage], PageMeta]:
    """Một trang tin nhắn của phiên — mới nhất trước khi sắp `createdAt,desc`."""
    newest_first = any(order.direction.value == "desc" for order in page.sort)
    with context.pools.connection(tenant) as connection:
        own_session(connection, session_id, profile.user_id)
        records, total = repository.list_messages(connection, session_id, page, newest_first)
    return [to_message(record) for record in records], page_meta(page, total)


def rate_message(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    message_id: int,
    rating: MessageRating | None,
) -> ChatMessage:
    """Ghi, đổi hoặc bỏ đánh giá một câu trả lời trong phiên của người gọi.

    Raises:
        AppError: 404 khi tin nhắn không có hoặc thuộc phiên người khác; 400 khi là câu hỏi hay lời chào.
    """
    with context.pools.connection(tenant) as connection:
        message = repository.find_message(connection, message_id)
        if message is None:
            raise not_found()
        own_session(connection, message.session_id, profile.user_id)
        is_answer = message.sender_type == SenderType.ASSISTANT and message.answer_kind != AnswerKind.GREETING
        if not is_answer:
            raise bad_request([FieldProblem("rating", "invalid")])
        value = None if rating is None else rating.value
        return to_message(repository.set_rating(connection, message_id, value))


def check_source(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    call: CallContext,
    document_id: int,
    generation: int,
) -> SourceAvailability:
    """Tài liệu nguồn còn mở được với người gọi không: còn tồn tại, đang dùng được, đúng thế hệ tệp đã trích, và người
    gọi còn quyền đọc. Mọi trường hợp không mở được trả cùng một kết quả."""
    with context.pools.connection(tenant) as connection:
        document = repository.find_source_document(connection, document_id)
    if document is None or document.active_generation is None or document.active_generation != generation:
        return UNAVAILABLE_SOURCE
    if not reader_scope(profile).can_read(document.scope_type, document.scope_dept_id, document.scope_role_id):
        return UNAVAILABLE_SOURCE
    scope_name = _scope_name(context, call, document.scope_dept_id, document.scope_role_id)
    return SourceAvailability(
        available=True, scope_type=document.scope_type, scope_name=scope_name, file_name=document.file_name
    )


def _scope_name(context: AppContext, call: CallContext, dept_id: int | None, role_id: int | None) -> str | None:
    """Tên đơn vị hoặc vai trò được đọc; toàn doanh nghiệp thì không có tên."""
    if dept_id is None and role_id is None:
        return None
    department_ids = [dept_id] if dept_id is not None else []
    role_ids = [role_id] if role_id is not None else []
    directory = context.org.get_directory(call, department_ids, role_ids, [])
    if dept_id is not None:
        return directory.department_name(dept_id)
    return directory.role_name(role_id) if role_id is not None else None


def _to_row(summary: SessionSummary) -> ChatSessionRow:
    return ChatSessionRow(
        id=summary.id,
        title=summary.title,
        created_at=summary.created_at,
        updated_at=summary.updated_at,
        first_question=summary.first_question,
        question_count=summary.question_count,
        not_helpful_count=summary.not_helpful_count,
    )
