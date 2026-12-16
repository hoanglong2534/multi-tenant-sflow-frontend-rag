"""Luồng hỏi trợ lý: kiểm câu hỏi → câu chào, câu nhờ làm thay trả câu cố định → giữ chỗ lượt hỏi (khoá nền tảng) →
ghi câu hỏi → truy xuất có lọc quyền → mô hình trả lời, có thể qua tối đa hai vòng gọi hàm tra cứu đơn → lọc định dạng
→ sửa số trích dẫn trỏ nhầm đoạn → hậu kiểm trích dẫn → ghi câu trả lời kèm bản chụp nguồn, hàm đã gọi và các mã đơn
nhắc tới.

Danh tính và quyền của người hỏi luôn lấy từ mã thông báo, không bao giờ từ nội dung câu hỏi; hàm tra cứu đơn gọi API
đơn bằng chính mã thông báo đó. Câu hỏi được xác nhận vào CSDL trước khi gọi mô hình, để mô hình lỗi thì câu hỏi vẫn còn
cho người dùng gửi lại; khi đó lượt đã giữ chỗ được hoàn. Không có đoạn nào đạt ngưỡng có căn cứ thì mô hình vẫn được
gọi (không kèm đoạn nào) để nó quyết có gọi hàm tra cứu đơn không.

Doanh nghiệp có khoá riêng thì cả nhúng câu hỏi lẫn trả lời đều dùng khoá riêng; khoá riêng bị dịch vụ từ chối thì báo
"dịch vụ không phản hồi" và ghi nhật ký hoạt động cho người quản trị — không lùi về khoá nền tảng.
"""

import time
from dataclasses import dataclass, field

from sflow_rag.chat import quota, repository
from sflow_rag.chat.action_request import ACTION_REFUSALS, is_action_request
from sflow_rag.chat.greeting import is_greeting
from sflow_rag.chat.prompt import HISTORY_MESSAGES, SYSTEM_INSTRUCTION, build_history, build_prompt, retrieval_text
from sflow_rag.chat.repository import MessageRecord, NewMessage, SessionRecord
from sflow_rag.chat.sanitizer import sanitize_answer
from sflow_rag.chat.schemas import AnswerKind, AskInput, AskResult, SenderType
from sflow_rag.chat.service import own_session
from sflow_rag.chat.snapshot import build_sources, to_message
from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language, render_message
from sflow_rag.context import AppContext
from sflow_rag.llm.chat import ChatReply, FunctionOptions, FunctionRound
from sflow_rag.llm.embedding import LlmPermanentError, LlmTemporaryError, usage_result_of
from sflow_rag.llm.keys import KeySource, ModelSet
from sflow_rag.retrieval.citation import check_citations
from sflow_rag.retrieval.citation_support import align_citations
from sflow_rag.retrieval.retriever import RetrievalResult
from sflow_rag.tenancy.llm_usage_log import UsageLog, elapsed_ms, record_usage
from sflow_rag.tenancy.pools import TenantConnection
from sflow_rag.tools.declarations import TICKET_FUNCTIONS
from sflow_rag.tools.runner import TicketLookup, ToolOutcome
from sflow_rag.vectorstore.authorized import AuthorizedChunk

QUESTION_MIN_CHARS = 3
"""Câu hỏi ngắn nhất."""

QUESTION_MAX_CHARS = 2000
"""Câu hỏi dài nhất."""

TITLE_MAX_CHARS = 80
"""Tiêu đề phiên sinh từ câu hỏi đầu dài tối đa chừng này ký tự."""

MAX_FUNCTION_ROUNDS = 2
"""Số vòng gọi hàm tối đa của một câu hỏi; hết vòng thì lượt gọi mô hình kế tiếp buộc trả lời bằng chữ."""

MAX_CALLS_PER_ROUND = 2
"""Số hàm chạy tối đa trong một vòng — mô hình xin nhiều hơn thì phần thừa bị bỏ."""

REJECTED_WHILE_ANSWERING = "Dịch vụ mô hình ngôn ngữ từ chối khoá riêng khi trả lời câu hỏi của trợ lý"
"""Nội dung nhật ký hoạt động khi khoá riêng bị từ chối lúc trả lời."""


@dataclass
class _Turn:
    """Những gì một lượt hỏi cần mang theo qua các bước."""

    context: AppContext
    connection: TenantConnection
    profile: AccessProfile
    language: Language
    session: SessionRecord
    question: MessageRecord
    models: ModelSet
    """Bộ nhúng, mô hình trả lời và nguồn khoá doanh nghiệp đang dùng."""
    lookup: TicketLookup
    reservation: quota.Reservation | None
    """Lượt đã giữ chỗ khi dùng khoá nền tảng; `None` khi doanh nghiệp dùng khoá riêng."""


@dataclass
class _Conversation:
    """Kết quả các lượt gọi mô hình của một câu hỏi."""

    text: str
    """Câu trả lời cuối bằng chữ."""
    outcomes: list[ToolOutcome] = field(default_factory=list)
    """Các hàm tra cứu đã chạy, theo thứ tự."""


def ask(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    call: CallContext,
    session_id: int,
    body: AskInput,
) -> AskResult:
    """Hỏi trợ lý trong một phiên của người gọi; trả câu hỏi đã ghi và câu trả lời.

    Raises:
        AppError: 400 câu hỏi ngoài 3–2.000 ký tự · 404 phiên không phải của người gọi · 429 hết lượt tháng hoặc nền
            tảng hết lượt chung trong ngày · 503 dịch vụ mô hình không phản hồi (câu hỏi vẫn được lưu).
    """
    language = Language(call.language)
    question_text = body.question.strip()
    if not QUESTION_MIN_CHARS <= len(question_text) <= QUESTION_MAX_CHARS:
        raise AppError(400, "MSG-137", {"n": len(question_text)})
    with context.pools.connection(tenant) as connection:
        session = own_session(connection, session_id, profile.user_id)
        _drop_unanswered(connection, session.id, body.retry_of_message_id)
        if is_greeting(question_text):
            return _greet(connection, session, question_text, language)
        if is_action_request(question_text):
            return _refuse_action(connection, session, question_text, language)
        mode = context.models.key_source(tenant.tenant_code)
        reservation = quota.reserve(context, tenant, mode, language)
        try:
            asked = _save_question(connection, session, question_text)
            connection.commit()
            # Giao dịch trả lời giữ lại khoá phiên ngay từ đầu: người dùng xoá phiên lúc mô hình đang soạn thì lệnh xoá
            # chờ câu trả lời ghi xong — không khoá chéo với nhật ký lượt gọi gắn vào câu hỏi; phiên đã bị xoá → 404
            own_session(connection, session.id, profile.user_id)
            models = context.models.resolve(tenant.tenant_code)
            lookup = TicketLookup(context.ticket, call, profile, language)
            turn = _Turn(context, connection, profile, language, session, asked, models, lookup, reservation)
            answer = _answer(turn)
        except (LlmTemporaryError, LlmPermanentError) as error:
            quota.release(context, tenant, reservation)
            if isinstance(error, LlmPermanentError) and mode is KeySource.TENANT_KEY:
                context.audit.key_rejected_in_use(tenant.tenant_code, REJECTED_WHILE_ANSWERING)
            daily_limit = quota.service_daily_limit_error(context, mode, error, language)
            if daily_limit is not None:
                raise daily_limit from error
            raise AppError(503, "MSG-57") from error
        except Exception:
            quota.release(context, tenant, reservation)
            raise
        finally:
            quota.return_unused_daily_calls(context, reservation)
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
    content = render_message("MSG-124", language)
    answer = _save_fixed_reply(connection, asked, content, AnswerKind.GREETING, "MSG-124")
    return AskResult(question=to_message(asked), answer=to_message(answer))


def _refuse_action(
    connection: TenantConnection, session: SessionRecord, question: str, language: Language
) -> AskResult:
    """Câu nhờ làm thay: trả lời giải thích trợ lý chỉ tra cứu, không gọi mô hình, không tính lượt."""
    asked = _save_question(connection, session, question)
    answer = _save_fixed_reply(connection, asked, ACTION_REFUSALS[language], AnswerKind.REFUSED)
    return AskResult(question=to_message(asked), answer=to_message(answer))


def _save_fixed_reply(
    connection: TenantConnection, question: MessageRecord, content: str, kind: str, code: str | None = None
) -> MessageRecord:
    """Ghi một câu trả lời cố định của trợ lý (không gọi mô hình) ngay dưới câu hỏi.

    `code` là mã câu báo khi nội dung là câu báo dựng sẵn — giao diện hiện lại đúng ngôn ngữ của người xem."""
    reply = NewMessage(
        session_id=question.session_id,
        sender_type=SenderType.ASSISTANT,
        content=content,
        answer_kind=kind,
        message_code=code,
        reply_to_message_id=question.id,
    )
    return repository.insert_message(connection, reply)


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


def _answer(turn: _Turn) -> MessageRecord:
    """Truy xuất rồi trả lời; trả câu trả lời đã ghi. Mô hình luôn được gọi nên lượt đã giữ chỗ luôn bị tính."""
    previous = repository.previous_question(turn.connection, turn.session.id, turn.question.id)
    search_text = retrieval_text(turn.question.content, previous)
    result = _retrieve(turn, search_text)
    if not result.grounded and search_text != turn.question.content:
        # Câu nối tiếp được ghép với câu trước để hiểu "còn … thì sao"; câu trước không liên quan (ví dụ "1 + 1 bằng
        # mấy") thì phần ghép làm loãng câu hỏi — tìm lại bằng chính câu hỏi này
        result = _retrieve(turn, turn.question.content)
    chunks = result.chunks if result.grounded else []
    conversation = _converse(turn, chunks)
    aligned = align_citations(sanitize_answer(conversation.text), [chunk.content for chunk in chunks])
    checked = check_citations(aligned, len(chunks))
    function = next((outcome.function for outcome in conversation.outcomes if outcome.function is not None), None)
    if checked.text.strip() == "" or (function is None and not checked.has_citation):
        return _save_refusal(turn)
    cited = [chunks[number - 1] for number in checked.cited]
    answer_kind = AnswerKind.SOURCED if function is None else AnswerKind.TICKET_LOOKUP
    answer = repository.insert_message(
        turn.connection,
        NewMessage(
            session_id=turn.session.id,
            sender_type=SenderType.ASSISTANT,
            content=checked.text,
            sources=[source.model_dump(mode="json") for source in build_sources(cited, checked.text)],
            answer_kind=answer_kind,
            reply_to_message_id=turn.question.id,
            function_called=None if function is None else function.value,
            ticket_refs=_ticket_refs(checked.text, conversation.outcomes),
        ),
    )
    return answer


def _converse(turn: _Turn, chunks: list[AuthorizedChunk]) -> _Conversation:
    """Gọi mô hình; mô hình xin gọi hàm thì chạy hàm rồi gọi lại kèm kết quả, tối đa hai vòng — lượt sau vòng cuối
    buộc trả lời bằng chữ."""
    rounds: list[FunctionRound] = []
    outcomes: list[ToolOutcome] = []
    for round_number in range(MAX_FUNCTION_ROUNDS + 1):
        options = FunctionOptions(TICKET_FUNCTIONS, tuple(rounds), allow_calls=round_number < MAX_FUNCTION_ROUNDS)
        reply = _call_model(turn, chunks, options)
        if not reply.function_calls or not options.allow_calls:
            return _Conversation(reply.text, outcomes)
        calls = reply.function_calls[:MAX_CALLS_PER_ROUND]
        done = [turn.lookup.run(call) for call in calls]
        outcomes.extend(done)
        rounds.append(FunctionRound(calls, tuple(outcome.payload for outcome in done)))
    raise AssertionError("vòng lặp gọi mô hình luôn trả ở lượt cuối")  # pragma: no cover


def _ticket_refs(text: str, outcomes: list[ToolOutcome]) -> list[dict[str, object]]:
    """Mã đơn có trong kết quả hàm và được nhắc trong câu trả lời, theo thứ tự xuất hiện, kèm khoá đơn."""
    ticket_ids: dict[str, int] = {}
    for outcome in outcomes:
        ticket_ids.update(outcome.ticket_ids)
    mentioned = sorted((text.find(code), code) for code in ticket_ids if code in text)
    return [{"ticketCode": code, "ticketId": ticket_ids[code]} for _, code in mentioned]


def _retrieve(turn: _Turn, search_text: str) -> RetrievalResult:
    """Truy xuất theo phạm vi đọc của người hỏi; ghi nhật ký lượt nhúng câu hỏi (kể cả khi lỗi)."""
    embedder = turn.models.embedder
    started = time.monotonic()
    try:
        result = turn.context.retriever.retrieve(turn.connection, turn.profile, search_text, embedder)
    except (LlmTemporaryError, LlmPermanentError) as error:
        _count_call(turn)
        _log(turn, "QUERY_EMBEDDING", embedder.model_id, 0, 0, started, usage_result_of(error))
        turn.connection.commit()
        raise
    _count_call(turn)
    _log(turn, "QUERY_EMBEDDING", embedder.model_id, result.query_tokens, 0, started, "SUCCESS")
    return result


def _call_model(turn: _Turn, chunks: list[AuthorizedChunk], functions: FunctionOptions) -> ChatReply:
    """Một lượt mô hình trên các đoạn đã kiểm quyền, kèm bốn hàm tra cứu đơn; ghi nhật ký lượt gọi (kể cả khi lỗi)."""
    chat_model = turn.models.chat_model
    messages = repository.messages_before(turn.connection, turn.session.id, turn.question.id, HISTORY_MESSAGES)
    prompt = build_prompt(turn.question.content, chunks)
    started = time.monotonic()
    try:
        reply = chat_model.answer(SYSTEM_INSTRUCTION, build_history(messages), prompt, functions)
    except (LlmTemporaryError, LlmPermanentError) as error:
        _count_call(turn)
        _log(turn, "CHAT_ANSWER", chat_model.model_id, 0, 0, started, usage_result_of(error))
        turn.connection.commit()
        raise
    _count_call(turn)
    _log(turn, "CHAT_ANSWER", chat_model.model_id, reply.input_tokens, reply.output_tokens, started, "SUCCESS")
    return reply


def _save_refusal(turn: _Turn) -> MessageRecord:
    """Lời từ chối thống nhất — một câu cho cả "không có tài liệu" lẫn "không được đọc tài liệu"."""
    content = render_message("MSG-123", turn.language)
    return _save_fixed_reply(turn.connection, turn.question, content, AnswerKind.REFUSED, "MSG-123")


def _count_call(turn: _Turn) -> None:
    """Đếm một lượt gọi vào trần ngày — chỉ khi dùng khoá nền tảng."""
    if not turn.models.uses_tenant_key:
        quota.count_daily_call(turn.context, turn.reservation)


def _log(
    turn: _Turn, operation: str, model: str, input_tokens: int, output_tokens: int, started: float, result: str
) -> None:
    record_usage(
        turn.connection,
        UsageLog(
            operation=operation,
            model=model,
            key_source=turn.models.key_source.value,
            user_id=turn.profile.user_id,
            chat_message_id=turn.question.id,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            latency_ms=elapsed_ms(started),
            result=result,
        ),
    )
