"""Luồng hỏi trợ lý: kiểm câu hỏi → câu chào, câu nhờ làm thay trả câu cố định → giữ chỗ lượt hỏi (khoá nền tảng) →
ghi câu hỏi → truy xuất có lọc quyền → mô hình trả lời, có thể qua tối đa hai vòng gọi hàm tra cứu đơn → lọc định dạng
→ sửa số trích dẫn trỏ nhầm đoạn → hậu kiểm trích dẫn → ghi câu trả lời kèm bản chụp nguồn, hàm đã gọi và các mã đơn
nhắc tới.

Danh tính và quyền của người hỏi luôn lấy từ mã thông báo, không bao giờ từ nội dung câu hỏi; hàm tra cứu đơn gọi API
đơn bằng chính mã thông báo đó. Câu hỏi được xác nhận vào CSDL trước khi gọi mô hình, để mô hình lỗi thì câu hỏi vẫn còn
cho người dùng gửi lại; khi đó lượt đã giữ chỗ được hoàn. Không có đoạn nào đạt ngưỡng có căn cứ thì mô hình vẫn được
gọi (không kèm đoạn nào) để nó quyết có gọi hàm tra cứu đơn không.

Lượt hỏi chỉ mượn kết nối CSDL lúc đọc, ghi rồi trả ngay: ghi câu hỏi, tìm đoạn, ghi câu trả lời kèm nhật ký lượt gọi.
Lúc chờ dịch vụ mô hình hay hàm tra cứu đơn thì không giữ kết nối nào — bể kết nối mỗi doanh nghiệp nhỏ, giữ suốt lúc
chờ thì vài người hỏi cùng lúc làm mọi thao tác khác của doanh nghiệp hết kết nối. Phiên bị xoá trong lúc mô hình đang
soạn thì lượt hỏi báo không tìm thấy; lượt gọi đã tốn vẫn có trong nhật ký mức dùng.

Doanh nghiệp có khoá riêng thì cả nhúng câu hỏi lẫn trả lời đều dùng khoá riêng; khoá riêng bị dịch vụ từ chối thì báo
"dịch vụ không phản hồi" và ghi nhật ký hoạt động cho người quản trị — không lùi về khoá nền tảng.
"""

import time
from dataclasses import dataclass, field, replace

from sflow_rag.chat import quota, repository
from sflow_rag.chat.action_request import ACTION_REFUSALS, is_action_request
from sflow_rag.chat.greeting import is_greeting
from sflow_rag.chat.prompt import HISTORY_MESSAGES, SYSTEM_INSTRUCTION, build_history, build_prompt, retrieval_text
from sflow_rag.chat.repository import MessageRecord, NewMessage, SessionLock, SessionRecord
from sflow_rag.chat.sanitizer import sanitize_answer
from sflow_rag.chat.schemas import AnswerKind, AskInput, AskResult, SenderType
from sflow_rag.chat.service import own_session
from sflow_rag.chat.snapshot import build_sources, to_message
from sflow_rag.clients.http import CallContext
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.errors import AppError, not_found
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

ANSWER_TIME_LIMIT_SECONDS = 80.0
"""Một lượt hỏi gọi dịch vụ mô hình (nhúng, trả lời, các vòng gọi hàm, kể cả thử lại) trong tối đa chừng này giây tính
từ lúc nhận câu hỏi; quá thì báo dịch vụ không phản hồi. Giao diện chờ lâu hơn một chút (90 giây) để luôn nhận được
câu trả lời hoặc câu báo lỗi, và cả hai dưới trần 100 giây mà Cloudflare cắt yêu cầu."""

REJECTED_WHILE_ANSWERING = "Dịch vụ mô hình ngôn ngữ từ chối khoá riêng khi trả lời câu hỏi của trợ lý"
"""Nội dung nhật ký hoạt động khi khoá riêng bị từ chối lúc trả lời."""


@dataclass(frozen=True)
class _Earlier:
    """Phần trước của phiên, đọc ngay lúc ghi câu hỏi — các bước sau không phải mượn kết nối để đọc lại."""

    previous_question: str | None
    """Câu hỏi liền trước — để hiểu câu nối tiếp kiểu "còn … thì sao"."""
    messages: list[tuple[str, str]]
    """Các tin gần nhất `(người gửi, nội dung)` đưa cho mô hình làm ngữ cảnh."""


@dataclass
class _Turn:
    """Những gì một lượt hỏi cần mang theo qua các bước. Không mang kết nối CSDL — bước nào cần thì mượn rồi trả."""

    context: AppContext
    tenant: TenantRuntime
    profile: AccessProfile
    language: Language
    question: MessageRecord
    """Câu hỏi đã ghi."""
    earlier: _Earlier
    models: ModelSet
    """Bộ nhúng, mô hình trả lời và nguồn khoá doanh nghiệp đang dùng."""
    lookup: TicketLookup
    reservation: quota.Reservation | None
    """Lượt đã giữ chỗ khi dùng khoá nền tảng; `None` khi doanh nghiệp dùng khoá riêng."""
    deadline: float
    """Mốc `time.monotonic()` mọi lần gọi dịch vụ mô hình của lượt hỏi phải xong trước."""
    usage: list[UsageLog] = field(default_factory=list)
    """Nhật ký các lượt gọi dịch vụ mô hình chưa ghi — ghi cùng câu trả lời, hoặc ngay khi dịch vụ lỗi."""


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
        AppError: 400 câu hỏi ngoài 3–2.000 ký tự · 404 phiên không phải của người gọi, hoặc bị xoá trong lúc mô hình
            đang soạn · 429 hết lượt tháng hoặc nền tảng hết lượt chung trong ngày · 503 dịch vụ mô hình không phản hồi
            (câu hỏi vẫn được lưu).
    """
    deadline = time.monotonic() + ANSWER_TIME_LIMIT_SECONDS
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
        reservation = quota.reserve(context, tenant, mode)
        try:
            asked = _save_question(connection, session, question_text)
            earlier = _read_earlier(connection, asked)
            connection.commit()
        except Exception:
            quota.release(context, tenant, reservation)
            raise
    try:
        models = context.models.resolve(tenant.tenant_code)
        lookup = TicketLookup(context.ticket, call, profile, language)
        turn = _Turn(context, tenant, profile, language, asked, earlier, models, lookup, reservation, deadline)
        answer = _answer(turn)
    except (LlmTemporaryError, LlmPermanentError) as error:
        quota.release(context, tenant, reservation)
        raise _service_error(context, tenant, mode, error) from error
    except Exception:
        quota.release(context, tenant, reservation)
        raise
    finally:
        quota.return_unused_daily_calls(context, reservation)
    if answer is None:
        # Phiên bị xoá (hoặc câu hỏi được gửi lại) trong lúc mô hình đang soạn: lượt gọi đã tốn nên không hoàn lượt
        raise not_found()
    return AskResult(question=to_message(asked), answer=to_message(answer))


def _service_error(context: AppContext, tenant: TenantRuntime, mode: KeySource, error: Exception) -> AppError:
    """Lỗi báo người hỏi khi dịch vụ mô hình lỗi: 429 khi khoá nền tảng hết hạn mức ngày, còn lại 503 "dịch vụ không
    phản hồi". Khoá riêng bị dịch vụ từ chối thì ghi thêm nhật ký hoạt động cho người quản trị."""
    if isinstance(error, LlmPermanentError) and mode is KeySource.TENANT_KEY:
        context.audit.key_rejected_in_use(tenant.tenant_code, REJECTED_WHILE_ANSWERING)
    daily_limit = quota.service_daily_limit_error(context, mode, error)
    if daily_limit is not None:
        return daily_limit
    return AppError(503, "MSG-57")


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
    answer = repository.insert_message(connection, _fixed_reply(asked, content, AnswerKind.GREETING, "MSG-124"))
    return AskResult(question=to_message(asked), answer=to_message(answer))


def _refuse_action(
    connection: TenantConnection, session: SessionRecord, question: str, language: Language
) -> AskResult:
    """Câu nhờ làm thay: trả lời giải thích trợ lý chỉ tra cứu, không gọi mô hình, không tính lượt."""
    asked = _save_question(connection, session, question)
    answer = repository.insert_message(connection, _fixed_reply(asked, ACTION_REFUSALS[language], AnswerKind.REFUSED))
    return AskResult(question=to_message(asked), answer=to_message(answer))


def _fixed_reply(question: MessageRecord, content: str, kind: str, code: str | None = None) -> NewMessage:
    """Câu trả lời cố định của trợ lý (không qua mô hình) ngay dưới câu hỏi.

    `code` là mã câu báo khi nội dung là câu báo dựng sẵn — giao diện hiện lại đúng ngôn ngữ của người xem."""
    return NewMessage(
        session_id=question.session_id,
        sender_type=SenderType.ASSISTANT,
        content=content,
        answer_kind=kind,
        message_code=code,
        reply_to_message_id=question.id,
    )


def _save_question(connection: TenantConnection, session: SessionRecord, question: str) -> MessageRecord:
    """Ghi câu hỏi; phiên chưa có tiêu đề thì lấy đầu câu hỏi làm tiêu đề."""
    asked = repository.insert_message(
        connection, NewMessage(session_id=session.id, sender_type=SenderType.USER, content=question)
    )
    repository.set_title_if_empty(connection, session.id, _title_from(question))
    return asked


def _read_earlier(connection: TenantConnection, question: MessageRecord) -> _Earlier:
    previous = repository.previous_question(connection, question.session_id, question.id)
    messages = repository.messages_before(connection, question.session_id, question.id, HISTORY_MESSAGES)
    return _Earlier(previous, messages)


def _title_from(question: str) -> str:
    one_line = " ".join(question.split())
    if len(one_line) <= TITLE_MAX_CHARS:
        return one_line
    return one_line[: TITLE_MAX_CHARS - 1].rstrip() + "…"


def _answer(turn: _Turn) -> MessageRecord | None:
    """Truy xuất rồi trả lời; trả câu trả lời đã ghi, `None` khi phiên hay câu hỏi bị xoá trong lúc mô hình đang soạn.
    Mô hình luôn được gọi nên lượt đã giữ chỗ luôn bị tính."""
    question = turn.question.content
    search_text = retrieval_text(question, turn.earlier.previous_question)
    result = _retrieve(turn, search_text)
    if not result.grounded and search_text != question:
        # Câu nối tiếp được ghép với câu trước để hiểu "còn … thì sao"; câu trước không liên quan (ví dụ "1 + 1 bằng
        # mấy") thì phần ghép làm loãng câu hỏi — tìm lại bằng chính câu hỏi này
        result = _retrieve(turn, question)
    chunks = result.chunks if result.grounded else []
    conversation = _converse(turn, chunks)
    aligned = align_citations(sanitize_answer(conversation.text), [chunk.content for chunk in chunks])
    checked = check_citations(aligned, len(chunks))
    function = next((outcome.function for outcome in conversation.outcomes if outcome.function is not None), None)
    if checked.text.strip() == "" or (function is None and not checked.has_citation):
        return _save_reply(turn, _refusal(turn))
    cited = [chunks[number - 1] for number in checked.cited]
    answer_kind = AnswerKind.SOURCED if function is None else AnswerKind.TICKET_LOOKUP
    reply = NewMessage(
        session_id=turn.question.session_id,
        sender_type=SenderType.ASSISTANT,
        content=checked.text,
        sources=[source.model_dump(mode="json") for source in build_sources(cited, checked.text)],
        answer_kind=answer_kind,
        reply_to_message_id=turn.question.id,
        function_called=None if function is None else function.value,
        ticket_refs=_ticket_refs(checked.text, conversation.outcomes),
    )
    return _save_reply(turn, reply)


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
    """Truy xuất theo phạm vi đọc của người hỏi: nhúng câu khi chưa giữ kết nối, xong mới mượn kết nối để tìm đoạn;
    ghi nhật ký lượt nhúng (kể cả khi lỗi)."""
    retriever = turn.context.retriever
    embedder = turn.models.embedder
    started = time.monotonic()
    try:
        embedded = retriever.embed_question(search_text, embedder, turn.deadline)
    except (LlmTemporaryError, LlmPermanentError) as error:
        _log_failed_call(turn, "QUERY_EMBEDDING", embedder.model_id, started, error)
        raise
    _count_call(turn)
    _log(turn, "QUERY_EMBEDDING", embedder.model_id, embedded.tokens, 0, started, "SUCCESS")
    with turn.context.pools.connection(turn.tenant) as connection:
        return retriever.find(connection, turn.profile, embedded)


def _call_model(turn: _Turn, chunks: list[AuthorizedChunk], functions: FunctionOptions) -> ChatReply:
    """Một lượt mô hình trên các đoạn đã kiểm quyền, kèm bốn hàm tra cứu đơn; ghi nhật ký lượt gọi (kể cả khi lỗi)."""
    chat_model = turn.models.chat_model
    prompt = build_prompt(turn.question.content, chunks)
    started = time.monotonic()
    try:
        history = build_history(turn.earlier.messages)
        reply = chat_model.answer(SYSTEM_INSTRUCTION, history, prompt, functions, deadline=turn.deadline)
    except (LlmTemporaryError, LlmPermanentError) as error:
        _log_failed_call(turn, "CHAT_ANSWER", chat_model.model_id, started, error)
        raise
    _count_call(turn)
    _log(turn, "CHAT_ANSWER", chat_model.model_id, reply.input_tokens, reply.output_tokens, started, "SUCCESS")
    return reply


def _refusal(turn: _Turn) -> NewMessage:
    """Lời từ chối thống nhất — một câu cho cả "không có tài liệu" lẫn "không được đọc tài liệu"."""
    content = render_message("MSG-123", turn.language)
    return _fixed_reply(turn.question, content, AnswerKind.REFUSED, "MSG-123")


def _save_reply(turn: _Turn, reply: NewMessage) -> MessageRecord | None:
    """Ghi câu trả lời cùng nhật ký các lượt gọi trong một giao dịch; `None` khi phiên hay câu hỏi đã bị xoá trong lúc
    chờ mô hình — khi đó vẫn ghi nhật ký (không gắn câu hỏi), vì lượt gọi đã tốn."""
    with turn.context.pools.connection(turn.tenant) as connection:
        question_kept = _hold_question(connection, turn.question)
        _write_usage(connection, turn, question_kept)
        if not question_kept:
            return None
        return repository.insert_message(connection, reply)


def _log_failed_call(
    turn: _Turn, operation: str, model: str, started: float, error: LlmTemporaryError | LlmPermanentError
) -> None:
    """Lượt gọi dịch vụ mô hình bị lỗi: vẫn tính vào trần ngày, thêm vào nhật ký rồi ghi ngay mọi lượt gọi đã có —
    trước khi lỗi đi tiếp thành câu báo cho người hỏi."""
    _count_call(turn)
    _log(turn, operation, model, 0, 0, started, usage_result_of(error))
    with turn.context.pools.connection(turn.tenant) as connection:
        _write_usage(connection, turn, _hold_question(connection, turn.question))


def _hold_question(connection: TenantConnection, question: MessageRecord) -> bool:
    """Khoá phiên rồi khoá câu hỏi tới hết giao dịch — cùng thứ tự với lệnh xoá phiên nên hai bên không khoá chéo;
    `False` khi phiên hay câu hỏi đã bị xoá (người dùng xoá phiên, hoặc gửi lại câu hỏi, lúc mô hình đang soạn)."""
    if repository.lock_session(connection, question.session_id, SessionLock.SHARE) is None:
        return False
    return repository.lock_message(connection, question.id)


def _write_usage(connection: TenantConnection, turn: _Turn, question_kept: bool) -> None:
    """Ghi nhật ký các lượt gọi chưa ghi; câu hỏi đã bị xoá thì ghi không gắn câu hỏi — như khi xoá phiên về sau."""
    for log in turn.usage:
        record_usage(connection, log if question_kept else replace(log, chat_message_id=None))
    turn.usage.clear()


def _count_call(turn: _Turn) -> None:
    """Đếm một lượt gọi vào trần ngày — chỉ khi dùng khoá nền tảng."""
    if not turn.models.uses_tenant_key:
        quota.count_daily_call(turn.context, turn.reservation)


def _log(
    turn: _Turn, operation: str, model: str, input_tokens: int, output_tokens: int, started: float, result: str
) -> None:
    """Thêm một lượt gọi vào nhật ký chờ ghi của lượt hỏi."""
    turn.usage.append(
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
        )
    )
