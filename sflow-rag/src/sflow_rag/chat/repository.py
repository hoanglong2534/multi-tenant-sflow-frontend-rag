"""Câu SQL của hỏi đáp trên CSDL một doanh nghiệp: phiên, tin nhắn (nguồn trích dẫn lưu `JSONB`), nhật ký mức dùng
mô hình, số tài liệu theo trạng thái và thông tin tài liệu nguồn để kiểm lại.

Mốc tạo tin nhắn dùng `clock_timestamp()` (giờ thật lúc ghi), không dùng giờ bắt đầu giao dịch — câu trả lời luôn đứng
sau câu hỏi khi sắp theo thời gian.
"""

from dataclasses import dataclass
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from psycopg.rows import class_row
from psycopg.types.json import Jsonb

from sflow_rag.common.paging import PageRequest
from sflow_rag.common.text import contains_pattern, strip_accents
from sflow_rag.indexing.store import fetch_int
from sflow_rag.security.reader_scope import ReaderScope
from sflow_rag.tenancy.pools import TenantConnection

MESSAGE_COLUMNS = """
    id, session_id, sender_type, content, sources, answer_kind, message_code, reply_to_message_id, function_called,
    ticket_refs, rating, created_at
"""
"""Cột của một tin nhắn — cùng thứ tự trường của `MessageRecord`."""


@dataclass(frozen=True)
class SessionRecord:
    """Một phiên hỏi đáp."""

    id: int
    user_id: int
    title: str | None
    created_at: datetime
    updated_at: datetime


@dataclass(frozen=True)
class SessionSummary:
    """Một dòng danh sách phiên kèm số liệu của trang lịch sử."""

    id: int
    title: str | None
    created_at: datetime
    updated_at: datetime
    first_question: str | None
    question_count: int
    not_helpful_count: int


@dataclass(frozen=True)
class MessageRecord:
    """Một tin nhắn như lưu trong CSDL."""

    id: int
    session_id: int
    sender_type: str
    content: str
    sources: list[dict[str, Any]] | None
    """Bản chụp nguồn dạng JSON camelCase, như trả cho giao diện."""
    answer_kind: str | None
    message_code: str | None
    reply_to_message_id: int | None
    function_called: str | None
    ticket_refs: list[dict[str, Any]] | None
    rating: str | None
    created_at: datetime


@dataclass(frozen=True)
class NewMessage:
    """Tin nhắn cần ghi."""

    session_id: int
    sender_type: str
    content: str
    sources: list[dict[str, Any]] | None = None
    answer_kind: str | None = None
    message_code: str | None = None
    reply_to_message_id: int | None = None
    function_called: str | None = None
    ticket_refs: list[dict[str, Any]] | None = None


@dataclass(frozen=True)
class SourceDocument:
    """Thông tin tài liệu nguồn để kiểm lại khi mở popup nguồn."""

    scope_type: str
    scope_dept_id: int | None
    scope_role_id: int | None
    active_generation: int | None
    """Thế hệ tệp đang phục vụ; `None` khi tài liệu chưa dùng được."""
    file_name: str | None


def create_session(connection: TenantConnection, user_id: int) -> SessionRecord:
    """Mở một phiên rỗng."""
    sql_text = "INSERT INTO chat_sessions (user_id) VALUES (%s) RETURNING id, user_id, title, created_at, updated_at"
    with connection.cursor(row_factory=class_row(SessionRecord)) as cursor:
        record = cursor.execute(sql_text, (user_id,)).fetchone()
    if record is None:
        raise RuntimeError("Không mở được phiên hỏi đáp")
    return record


class SessionLock(StrEnum):
    """Khoá giữ trên dòng phiên tới hết giao dịch."""

    SHARE = "FOR KEY SHARE"
    """Đổi tên, đánh giá, hỏi: lệnh xoá phiên phải chờ thao tác này xong; các thao tác giữ khoá này không chặn nhau."""
    DELETE = "FOR UPDATE"
    """Xoá phiên: lấy ngay khoá ghi — lấy khoá chia sẻ rồi mới nâng lên thì hai lệnh xoá cùng lúc khoá chéo nhau."""


def lock_session(connection: TenantConnection, session_id: int, lock: SessionLock) -> SessionRecord | None:
    """Phiên theo khoá, giữ khoá dòng tới hết giao dịch; `None` khi phiên không có hoặc vừa bị xoá.

    Thao tác ghi vào phiên luôn khoá dòng phiên trước rồi mới tới tin nhắn — cùng thứ tự với lệnh xoá phiên (xoá phiên
    rồi xoá tin nhắn theo dây chuyền), nên hai bên không khoá chéo nhau."""
    sql_text = f"SELECT id, user_id, title, created_at, updated_at FROM chat_sessions WHERE id = %s {lock.value}"  # noqa: S608
    with connection.cursor(row_factory=class_row(SessionRecord)) as cursor:
        return cursor.execute(sql_text, (session_id,)).fetchone()


SESSION_SUMMARY_SELECT = """
SELECT s.id, s.title, s.created_at, s.updated_at,
       (SELECT m.content FROM chat_messages m WHERE m.session_id = s.id AND m.sender_type = 'USER'
        ORDER BY m.created_at, m.id LIMIT 1) AS first_question,
       (SELECT COUNT(*) FROM chat_messages m
        WHERE m.session_id = s.id AND m.sender_type = 'USER')::int AS question_count,
       (SELECT COUNT(*) FROM chat_messages m
        WHERE m.session_id = s.id AND m.rating = 'NOT_HELPFUL')::int AS not_helpful_count
"""
"""Phần SELECT của một dòng tóm tắt phiên: câu hỏi đầu, số câu hỏi, số câu trả lời bị đánh giá không hữu ích."""


def list_sessions(
    connection: TenantConnection,
    user_id: int,
    q: str | None,
    from_date: date | None,
    to_date: date | None,
    page: PageRequest,
) -> tuple[list[SessionSummary], int]:
    """Một trang phiên của người dùng, cập nhật gần nhất trước, lọc theo từ khoá (tiêu đề, câu hỏi hoặc câu trả lời,
    không phân biệt dấu) và ngày cập nhật theo giờ Việt Nam; kèm tổng số phiên khớp."""
    where = """
        WHERE s.user_id = %(user_id)s
          AND (%(from_date)s::date IS NULL OR (s.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= %(from_date)s)
          AND (%(to_date)s::date IS NULL OR (s.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= %(to_date)s)
          AND (%(pattern)s::text IS NULL
               OR lower(unaccent(coalesce(s.title, ''))) LIKE %(pattern)s
               OR EXISTS (SELECT 1 FROM chat_messages m
                          WHERE m.session_id = s.id AND lower(unaccent(m.content)) LIKE %(pattern)s))
    """
    params: dict[str, object] = {
        "user_id": user_id,
        "from_date": from_date,
        "to_date": to_date,
        "pattern": None if q is None else like_pattern(q),
        "limit": page.size,
        "offset": page.offset,
    }
    total = fetch_int(connection, f"SELECT COUNT(*) FROM chat_sessions s {where}", params)  # noqa: S608
    sql_text = f"""
        {SESSION_SUMMARY_SELECT}
        FROM chat_sessions s {where}
        ORDER BY s.updated_at DESC, s.id DESC
        LIMIT %(limit)s OFFSET %(offset)s
    """
    with connection.cursor(row_factory=class_row(SessionSummary)) as cursor:
        return cursor.execute(sql_text, params).fetchall(), total


def find_session_summary(connection: TenantConnection, session_id: int) -> SessionSummary:
    """Một phiên kèm số liệu, như một dòng danh sách."""
    sql_text = f"{SESSION_SUMMARY_SELECT} FROM chat_sessions s WHERE s.id = %s"
    with connection.cursor(row_factory=class_row(SessionSummary)) as cursor:
        summary = cursor.execute(sql_text, (session_id,)).fetchone()
    if summary is None:
        raise RuntimeError(f"Phiên hỏi đáp {session_id} không còn")
    return summary


def rename_session(connection: TenantConnection, session_id: int, title: str) -> None:
    """Đổi tiêu đề phiên."""
    connection.execute("UPDATE chat_sessions SET title = %s WHERE id = %s", (title, session_id))


def set_title_if_empty(connection: TenantConnection, session_id: int, title: str) -> None:
    """Đặt tiêu đề cho phiên chưa có tiêu đề; phiên đã có thì chỉ ghi mốc cập nhật."""
    connection.execute(
        "UPDATE chat_sessions SET title = coalesce(title, %s), updated_at = clock_timestamp() WHERE id = %s",
        (title, session_id),
    )


def delete_session(connection: TenantConnection, session_id: int) -> None:
    """Xoá phiên; tin nhắn xoá theo dây chuyền."""
    connection.execute("DELETE FROM chat_sessions WHERE id = %s", (session_id,))


@dataclass(frozen=True)
class PersonalSession:
    """Một phiên hỏi đáp trong bản xuất dữ liệu cá nhân."""

    id: int
    title: str | None
    created_at: datetime
    updated_at: datetime


@dataclass(frozen=True)
class PersonalMessage:
    """Một tin nhắn trong bản xuất dữ liệu cá nhân — cả câu hỏi của người đó lẫn câu trả lời của trợ lý."""

    session_id: int
    sender_type: str
    content: str
    created_at: datetime
    rating: str | None


def sessions_of_user(connection: TenantConnection, user_id: int) -> list[PersonalSession]:
    """Mọi phiên hỏi đáp của một người, cũ nhất trước."""
    sql_text = """
        SELECT id, title, created_at, updated_at FROM chat_sessions WHERE user_id = %s ORDER BY created_at, id
    """
    with connection.cursor(row_factory=class_row(PersonalSession)) as cursor:
        return cursor.execute(sql_text, (user_id,)).fetchall()


def messages_of_user(connection: TenantConnection, user_id: int) -> list[PersonalMessage]:
    """Mọi tin nhắn trong các phiên của một người, theo phiên rồi theo thời gian."""
    sql_text = """
        SELECT m.session_id, m.sender_type, m.content, m.created_at, m.rating
        FROM chat_messages m JOIN chat_sessions s ON s.id = m.session_id
        WHERE s.user_id = %s
        ORDER BY m.session_id, m.created_at, m.id
    """
    with connection.cursor(row_factory=class_row(PersonalMessage)) as cursor:
        return cursor.execute(sql_text, (user_id,)).fetchall()


def delete_sessions_of_user(connection: TenantConnection, user_id: int) -> tuple[int, int]:
    """Xoá mọi phiên của một người (tin nhắn xoá theo dây chuyền); trả `(số phiên, số tin nhắn)` đã xoá."""
    message_count = fetch_int(
        connection,
        "SELECT COUNT(*) FROM chat_messages m JOIN chat_sessions s ON s.id = m.session_id WHERE s.user_id = %s",
        (user_id,),
    )
    deleted = connection.execute("DELETE FROM chat_sessions WHERE user_id = %s", (user_id,))
    return deleted.rowcount, message_count


def list_messages(
    connection: TenantConnection, session_id: int, page: PageRequest, newest_first: bool
) -> tuple[list[MessageRecord], int]:
    """Một trang tin nhắn của phiên kèm tổng số tin."""
    total = fetch_int(connection, "SELECT COUNT(*) FROM chat_messages WHERE session_id = %s", (session_id,))
    order = "DESC" if newest_first else "ASC"
    sql_text = f"""
        SELECT {MESSAGE_COLUMNS} FROM chat_messages WHERE session_id = %s
        ORDER BY created_at {order}, id {order} LIMIT %s OFFSET %s
    """  # noqa: S608 — chiều sắp chỉ là ASC hoặc DESC chọn trong mã
    with connection.cursor(row_factory=class_row(MessageRecord)) as cursor:
        return cursor.execute(sql_text, (session_id, page.size, page.offset)).fetchall(), total


def find_message(connection: TenantConnection, message_id: int) -> MessageRecord | None:
    """Tin nhắn theo khoá."""
    sql_text = f"SELECT {MESSAGE_COLUMNS} FROM chat_messages WHERE id = %s"  # noqa: S608
    with connection.cursor(row_factory=class_row(MessageRecord)) as cursor:
        return cursor.execute(sql_text, (message_id,)).fetchone()


def lock_message(connection: TenantConnection, message_id: int) -> bool:
    """Giữ khoá chia sẻ trên một tin nhắn tới hết giao dịch, để tin không bị xoá trong lúc ghi câu trả lời hay nhật ký
    gắn vào nó; `False` khi tin đã bị xoá. Khoá dòng phiên trước khi gọi hàm này — cùng thứ tự với lệnh xoá phiên."""
    row = connection.execute("SELECT id FROM chat_messages WHERE id = %s FOR KEY SHARE", (message_id,)).fetchone()
    return row is not None


def has_answer(connection: TenantConnection, question_id: int) -> bool:
    """Câu hỏi đã có câu trả lời chưa."""
    sql_text = "SELECT COUNT(*) FROM chat_messages WHERE reply_to_message_id = %s"
    return fetch_int(connection, sql_text, (question_id,)) > 0


def insert_message(connection: TenantConnection, message: NewMessage) -> MessageRecord:
    """Ghi một tin nhắn."""
    sql_text = f"""
        INSERT INTO chat_messages (session_id, sender_type, content, sources, answer_kind, message_code,
                                   reply_to_message_id, function_called, ticket_refs, created_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, clock_timestamp())
        RETURNING {MESSAGE_COLUMNS}
    """  # noqa: S608
    sources = None if message.sources is None else Jsonb(message.sources)
    ticket_refs = None if message.ticket_refs is None else Jsonb(message.ticket_refs)
    params = (
        message.session_id,
        message.sender_type,
        message.content,
        sources,
        message.answer_kind,
        message.message_code,
        message.reply_to_message_id,
        message.function_called,
        ticket_refs,
    )
    with connection.cursor(row_factory=class_row(MessageRecord)) as cursor:
        record = cursor.execute(sql_text, params).fetchone()
    if record is None:
        raise RuntimeError("Không ghi được tin nhắn")
    return record


def delete_message(connection: TenantConnection, message_id: int) -> None:
    """Xoá một tin nhắn."""
    connection.execute("DELETE FROM chat_messages WHERE id = %s", (message_id,))


def set_rating(connection: TenantConnection, message_id: int, rating: str | None) -> MessageRecord:
    """Ghi (hoặc bỏ) đánh giá của một tin nhắn."""
    sql_text = f"UPDATE chat_messages SET rating = %s WHERE id = %s RETURNING {MESSAGE_COLUMNS}"  # noqa: S608
    with connection.cursor(row_factory=class_row(MessageRecord)) as cursor:
        record = cursor.execute(sql_text, (rating, message_id)).fetchone()
    if record is None:
        raise RuntimeError(f"Tin nhắn {message_id} không còn")
    return record


def messages_before(connection: TenantConnection, session_id: int, before_id: int, limit: int) -> list[tuple[str, str]]:
    """Các tin nhắn `(người gửi, nội dung)` ngay trước một tin, theo thứ tự thời gian, tối đa `limit` tin."""
    sql_text = """
        SELECT sender_type, content FROM (
          SELECT sender_type, content, created_at, id FROM chat_messages
          WHERE session_id = %s AND id <> %s
            AND created_at <= (SELECT created_at FROM chat_messages WHERE id = %s)
          ORDER BY created_at DESC, id DESC LIMIT %s
        ) recent ORDER BY created_at, id
    """
    rows = connection.execute(sql_text, (session_id, before_id, before_id, limit)).fetchall()
    return [(str(row[0]), str(row[1])) for row in rows]


def previous_question(connection: TenantConnection, session_id: int, before_id: int) -> str | None:
    """Câu hỏi liền trước một câu hỏi trong phiên."""
    sql_text = """
        SELECT content FROM chat_messages
        WHERE session_id = %s AND sender_type = 'USER' AND id <> %s
          AND created_at <= (SELECT created_at FROM chat_messages WHERE id = %s)
        ORDER BY created_at DESC, id DESC LIMIT 1
    """
    row = connection.execute(sql_text, (session_id, before_id, before_id)).fetchone()
    return None if row is None else str(row[0])


def document_counts(connection: TenantConnection, scope: ReaderScope) -> tuple[int, int]:
    """Số tài liệu `(đang chờ hoặc đang xử lý, đã dùng được)` trong phạm vi người hỏi đọc được — tài liệu ngoài phạm
    vi không được tính, kể cả chỉ là con số, để người hỏi không biết nó tồn tại."""
    row = connection.execute(
        """
        SELECT COUNT(*) FILTER (WHERE active_file_id IS NULL AND status IN ('UPLOADED', 'PROCESSING')),
               COUNT(*) FILTER (WHERE active_file_id IS NOT NULL)
        FROM knowledge_documents
        WHERE %(sees_all)s
           OR scope_type = 'ALL'
           OR scope_dept_id = ANY(%(departments)s::bigint[])
           OR scope_role_id = ANY(%(roles)s::bigint[])
        """,
        {"sees_all": scope.sees_all, "departments": list(scope.department_chain), "roles": list(scope.role_ids)},
    ).fetchone()
    if row is None:
        return 0, 0
    return int(str(row[0])), int(str(row[1]))


def find_source_document(connection: TenantConnection, document_id: int) -> SourceDocument | None:
    """Phạm vi đọc và tệp đang phục vụ của một tài liệu; `None` khi tài liệu không còn."""
    sql_text = """
        SELECT d.scope_type, d.scope_dept_id, d.scope_role_id, f.generation AS active_generation, f.file_name
        FROM knowledge_documents d LEFT JOIN knowledge_files f ON f.id = d.active_file_id
        WHERE d.id = %s
    """
    with connection.cursor(row_factory=class_row(SourceDocument)) as cursor:
        return cursor.execute(sql_text, (document_id,)).fetchone()


def like_pattern(q: str) -> str:
    """Mẫu `LIKE` không phân biệt hoa thường, dấu: thoát ký tự đặc biệt rồi bọc `%…%`. CSDL bỏ dấu phía cột."""
    return contains_pattern(strip_accents(q.strip()))
