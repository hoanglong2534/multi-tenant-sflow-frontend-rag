"""Luồng hỏi trợ lý: kiểm câu hỏi → câu chào trả câu cố định → giữ chỗ lượt hỏi (khoá nền tảng) → ghi câu hỏi →
truy xuất có lọc quyền → một lượt mô hình → lọc định dạng → hậu kiểm trích dẫn → ghi câu trả lời kèm bản chụp nguồn.

Danh tính và quyền của người hỏi luôn lấy từ mã thông báo, không bao giờ từ nội dung câu hỏi. Câu hỏi được xác nhận
vào CSDL trước khi gọi mô hình, để mô hình lỗi thì câu hỏi vẫn còn cho người dùng gửi lại; khi đó lượt đã giữ chỗ được
hoàn. Không có đoạn nào đạt ngưỡng có căn cứ thì từ chối ngay, không gọi mô hình và hoàn lượt.
"""

import time
from dataclasses import dataclass

from sflow_rag.chat import quota, repository
from sflow_rag.chat.greeting import is_greeting
from sflow_rag.chat.prompt import HISTORY_MESSAGES, SYSTEM_INSTRUCTION, build_history, build_prompt, retrieval_text
from sflow_rag.chat.repository import MessageRecord, NewMessage, SessionRecord, UsageLog
from sflow_rag.chat.sanitizer import sanitize_answer
from sflow_rag.chat.schemas import AnswerKind, AskInput, AskResult, KeyMode, SenderType
from sflow_rag.chat.service import own_session
from sflow_rag.chat.snapshot import build_sources, to_message
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language, render_message
from sflow_rag.context import AppContext
from sflow_rag.llm.embedding import LlmPermanentError, LlmTemporaryError
from sflow_rag.retrieval.citation import check_citations
from sflow_rag.retrieval.retriever import RetrievalResult
from sflow_rag.tenancy.pools import TenantConnection
from sflow_rag.vectorstore.authorized import AuthorizedChunk

QUESTION_MIN_CHARS = 3
"""Câu hỏi ngắn nhất."""

QUESTION_MAX_CHARS = 2000
"""Câu hỏi dài nhất."""

TITLE_MAX_CHARS = 80
"""Tiêu đề phiên sinh từ câu hỏi đầu dài tối đa chừng này ký tự."""


@dataclass
class _Turn:
    """Những gì một lượt hỏi cần mang theo qua các bước."""

    context: AppContext
    connection: TenantConnection
    profile: AccessProfile
    language: Language
    session: SessionRecord
    question: MessageRecord
    key_source: KeyMode


def ask(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    language: Language,
    session_id: int,
    body: AskInput,
) -> AskResult:
    """Hỏi trợ lý trong một phiên của người gọi; trả câu hỏi đã ghi và câu trả lời.

    Raises:
        AppError: 400 câu hỏi ngoài 3–2.000 ký tự · 404 phiên không phải của người gọi · 429 hết lượt tháng hoặc nền
            tảng hết lượt chung trong ngày · 503 dịch vụ mô hình không phản hồi (câu hỏi vẫn được lưu).
    """
    question_text = body.question.strip()
    if not QUESTION_MIN_CHARS <= len(question_text) <= QUESTION_MAX_CHARS:
        raise AppError(400, "MSG-137", {"n": len(question_text)})
    with context.pools.connection(tenant) as connection:
        session = own_session(connection, session_id, profile.user_id)
        _drop_unanswered(connection, session.id, body.retry_of_message_id)
        if is_greeting(question_text):
            return _greet(connection, session, question_text, language)
        mode = quota.key_mode(context, tenant)
        reservation = quota.reserve(context, tenant, mode, language)
        try:
            asked = _save_question(connection, session, question_text)
            connection.commit()
            turn = _Turn(context, connection, profile, language, session, asked, mode)
            answer, model_called = _answer(turn)
        except (LlmTemporaryError, LlmPermanentError) as error:
            quota.release(context, tenant, reservation)
            raise AppError(503, "MSG-57") from error
        except Exception:
            quota.release(context, tenant, reservation)
            raise
        if not model_called:
            quota.release(context, tenant, reservation)
        return AskResult(question=to_message(asked), answer=to_message(answer))


def _drop_unanswered(connection: TenantConnection, session_id: int, message_id: int | None) -> None:
    """Gửi lại: bỏ câu hỏi cũ chưa có câu trả lời của chính phiên này, để câu hỏi được ghi lại ở cuối phiên, không lặp.
    Khoá không trỏ tới câu hỏi bỏ dở của phiên thì bỏ qua."""
    if message_id is None:
        return
    message = repository.find_message(connection, message_id)
    if message is None or message.session_id != session_id or message.sender_type != SenderType.USER:
        return
    if not repository.has_answer(connection, message_id):
        repository.delete_message(connection, message_id)


def _greet(connection: TenantConnection, session: SessionRecord, question: str, language: Language) -> AskResult:
    """Câu chào, cảm ơn: trả câu cố định, không gọi mô hình, không tính lượt."""
    asked = _save_question(connection, session, question)
    answer = repository.insert_message(
        connection,
        NewMessage(
            session_id=session.id,
            sender_type=SenderType.ASSISTANT,
            content=render_message("MSG-124", language),
            answer_kind=AnswerKind.GREETING,
            message_code="MSG-124",
            reply_to_message_id=asked.id,
        ),
    )
    return AskResult(question=to_message(asked), answer=to_message(answer))


def _save_question(connection: TenantConnection, session: SessionRecord, question: str) -> MessageRecord:
    """Ghi câu hỏi; phiên chưa có tiêu đề thì lấy đầu câu hỏi làm tiêu đề."""
    asked = repository.insert_message(
        connection, NewMessage(session_id=session.id, sender_type=SenderType.USER, content=question)
    )
    repository.set_title_if_empty(connection, session.id, _title_from(question))
    return asked


def _title_from(question: str) -> str:
    one_line = " ".join(question.split())
    if len(one_line) <= TITLE_MAX_CHARS:
        return one_line
    return one_line[: TITLE_MAX_CHARS - 1].rstrip() + "…"


def _answer(turn: _Turn) -> tuple[MessageRecord, bool]:
    """Truy xuất rồi trả lời; trả câu trả lời đã ghi và cờ đã gọi mô hình trả lời chưa."""
    previous = repository.previous_question(turn.connection, turn.session.id, turn.question.id)
    search_text = retrieval_text(turn.question.content, previous)
    result = _retrieve(turn, search_text)
    if not result.grounded:
        return _save_refusal(turn), False
    reply_text = _call_model(turn, result.chunks)
    checked = check_citations(sanitize_answer(reply_text), len(result.chunks))
    if not checked.has_citation:
        return _save_refusal(turn), True
    cited = [result.chunks[number - 1] for number in checked.cited]
    answer = repository.insert_message(
        turn.connection,
        NewMessage(
            session_id=turn.session.id,
            sender_type=SenderType.ASSISTANT,
            content=checked.text,
            sources=[source.model_dump(mode="json") for source in build_sources(cited, checked.text)],
            answer_kind=AnswerKind.SOURCED,
            reply_to_message_id=turn.question.id,
        ),
    )
    return answer, True


def _retrieve(turn: _Turn, search_text: str) -> RetrievalResult:
    """Truy xuất theo phạm vi đọc của người hỏi; ghi nhật ký lượt nhúng câu hỏi (kể cả khi lỗi)."""
    context = turn.context
    started = time.monotonic()
    try:
        result = context.retriever.retrieve(turn.connection, turn.profile, search_text)
    except (LlmTemporaryError, LlmPermanentError) as error:
        _count_call(turn)
        _log(turn, "QUERY_EMBEDDING", context.embedder.model_id, 0, 0, started, _failure_result(error))
        turn.connection.commit()
        raise
    _count_call(turn)
    _log(turn, "QUERY_EMBEDDING", context.embedder.model_id, result.query_tokens, 0, started, "SUCCESS")
    return result


def _call_model(turn: _Turn, chunks: list[AuthorizedChunk]) -> str:
    """Một lượt mô hình trả lời trên các đoạn đã kiểm quyền; ghi nhật ký lượt gọi (kể cả khi lỗi)."""
    context = turn.context
    messages = repository.messages_before(turn.connection, turn.session.id, turn.question.id, HISTORY_MESSAGES)
    prompt = build_prompt(turn.question.content, chunks)
    started = time.monotonic()
    try:
        reply = context.chat_model.answer(SYSTEM_INSTRUCTION, build_history(messages), prompt)
    except (LlmTemporaryError, LlmPermanentError) as error:
        _count_call(turn)
        _log(turn, "CHAT_ANSWER", context.chat_model.model_id, 0, 0, started, _failure_result(error))
        turn.connection.commit()
        raise
    _count_call(turn)
    _log(turn, "CHAT_ANSWER", context.chat_model.model_id, reply.input_tokens, reply.output_tokens, started, "SUCCESS")
    return reply.text


def _save_refusal(turn: _Turn) -> MessageRecord:
    """Lời từ chối thống nhất — một câu cho cả "không có tài liệu" lẫn "không được đọc tài liệu"."""
    return repository.insert_message(
        turn.connection,
        NewMessage(
            session_id=turn.session.id,
            sender_type=SenderType.ASSISTANT,
            content=render_message("MSG-123", turn.language),
            answer_kind=AnswerKind.REFUSED,
            message_code="MSG-123",
            reply_to_message_id=turn.question.id,
        ),
    )


def _count_call(turn: _Turn) -> None:
    """Đếm một lượt gọi vào trần ngày — chỉ khi dùng khoá nền tảng."""
    if turn.key_source is KeyMode.PLATFORM_KEY:
        turn.context.daily_cap.count_call()


def _log(
    turn: _Turn, operation: str, model: str, input_tokens: int, output_tokens: int, started: float, result: str
) -> None:
    latency_ms = int((time.monotonic() - started) * 1000)
    repository.log_usage(
        turn.connection,
        UsageLog(
            operation=operation,
            model=model,
            key_source=turn.key_source.value,
            user_id=turn.profile.user_id,
            chat_message_id=turn.question.id,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            latency_ms=latency_ms,
            result=result,
        ),
    )


def _failure_result(error: LlmTemporaryError | LlmPermanentError) -> str:
    if isinstance(error, LlmTemporaryError) and error.rate_limited:
        return "RATE_LIMITED"
    if isinstance(error, LlmTemporaryError) and error.timed_out:
        return "TIMEOUT"
    return "FAILED"
