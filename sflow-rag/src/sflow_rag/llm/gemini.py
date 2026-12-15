"""Bộ nhúng và mô hình trả lời gọi Gemini qua SDK chính thức `google-genai`.

Véc-tơ cắt còn 768 chiều rồi chuẩn hoá về độ dài 1 — bản cắt ngắn của Gemini không tự chuẩn hoá, mà so khoảng cách
cô-sin cần véc-tơ cùng thang. Với `gemini-embedding-2`, loại tác vụ được ghi thành tiền tố trong nội dung; các mô
hình cũ dùng trường `task_type`. Mô hình trả lời gọi một lượt `generate_content`, trần 800 token ra, chờ tối đa 20
giây để kịp trần 30 giây của giao diện; khi được khai báo hàm thì mô hình có thể trả yêu cầu gọi hàm, máy chủ tự chạy
rồi gửi kết quả ở lượt sau. Gemini báo lỗi phía máy chủ (quá tải, 500, 503) thì tự thử lại hai lần, cách 1 rồi 2 giây.
"""

import logging
import math
import time
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import httpx
from google import genai
from google.genai import errors, types

from sflow_rag.ingestion.limits import CHARS_PER_TOKEN
from sflow_rag.llm.chat import (
    MAX_OUTPUT_TOKENS,
    ChatReply,
    ChatTurn,
    FunctionCall,
    FunctionOptions,
    FunctionSpec,
)
from sflow_rag.llm.embedding import EMBEDDING_DIMENSIONS, EmbeddingBatch, LlmPermanentError, LlmTemporaryError

REQUEST_TIMEOUT_MS = 30_000
"""Chờ tối đa một lần gọi nhúng, mili giây."""

CHAT_TIMEOUT_MS = 20_000
"""Chờ tối đa một lượt trả lời, mili giây — cộng truy xuất vẫn dưới trần 30 giây phía giao diện."""

CHAT_TEMPERATURE = 0.2
"""Độ ngẫu nhiên thấp: câu trả lời bám tài liệu, ít diễn đạt lại."""

TOO_MANY_REQUESTS = 429
"""Mã HTTP khi vượt hạn mức tốc độ của khoá."""

REQUEST_TIMEOUT = 408
"""Mã HTTP khi dịch vụ hết thời gian chờ phía nó."""

DAILY_QUOTA_MARK = "PerDay"
"""Phần tên của mọi hạn mức theo ngày trong `quotaId` mà Gemini trả kèm lỗi 429."""

DOCUMENT_TASK = "RETRIEVAL_DOCUMENT"
"""Loại tác vụ khi nhúng đoạn tài liệu."""

QUERY_TASK = "RETRIEVAL_QUERY"
"""Loại tác vụ khi nhúng câu hỏi để tìm đoạn tài liệu."""


SERVER_RETRY_DELAYS = (1.0, 2.0)
"""Số giây chờ trước mỗi lần thử lại khi Gemini báo lỗi phía máy chủ. Lỗi này (thường là "mô hình đang quá tải") hay
hết sau vài giây và trả về nhanh, nên thử lại ngay trong lượt gọi thay vì báo lỗi cho người hỏi."""

logger = logging.getLogger(__name__)


class GeminiEmbeddingProvider:
    """Nhúng bằng một khoá Gemini. An toàn đa luồng (SDK dùng một kết nối HTTP giữ sẵn)."""

    def __init__(
        self,
        api_key: str,
        model: str,
        http_client: httpx.Client | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        """`http_client`, `sleep` chỉ để kiểm thử gắn bộ trả lời giả và bỏ chờ; chạy thật để mặc định."""
        options = types.HttpOptions(timeout=REQUEST_TIMEOUT_MS, httpx_client=http_client)
        self._client = genai.Client(api_key=api_key, http_options=options)
        self._model = model
        self._sleep = sleep

    @property
    def model_id(self) -> str:
        """Tên mô hình nhúng."""
        return self._model

    def embed_documents(self, texts: list[str]) -> EmbeddingBatch:
        """Nhúng một lô đoạn tài liệu trong một lần gọi."""
        return self._embed(texts, DOCUMENT_TASK)

    def embed_query(self, text: str) -> EmbeddingBatch:
        """Nhúng một câu hỏi."""
        return self._embed([text], QUERY_TASK)

    def _embed(self, texts: list[str], task_type: str) -> EmbeddingBatch:
        is_embedding_2 = self._model.removeprefix("models/") == "gemini-embedding-2"
        if is_embedding_2:
            inputs = [_embedding_2_input(text, task_type) for text in texts]
            config = types.EmbedContentConfig(output_dimensionality=EMBEDDING_DIMENSIONS)
        else:
            inputs = texts
            config = types.EmbedContentConfig(task_type=task_type, output_dimensionality=EMBEDDING_DIMENSIONS)
        contents = [types.Content(parts=[types.Part(text=text)]) for text in inputs]
        response = _call_with_server_retry(
            lambda: self._client.models.embed_content(model=self._model, contents=contents, config=config), self._sleep
        )
        embeddings = response.embeddings or []
        if len(embeddings) != len(texts):
            raise LlmTemporaryError(f"Gemini trả {len(embeddings)} véc-tơ cho {len(texts)} đoạn")
        vectors = [_normalize(embedding.values or []) for embedding in embeddings]
        return EmbeddingBatch(vectors=vectors, input_tokens=_token_count(embeddings, texts))


def _embedding_2_input(text: str, task_type: str) -> str:
    """Nội dung gửi Gemini Embedding 2: loại tác vụ ghi thành tiền tố vì mô hình này không nhận trường `task_type`.
    Đoạn tài liệu lấy dòng đầu làm tiêu đề (không có thì ghi `none`)."""
    if task_type == DOCUMENT_TASK:
        title, separator, content = text.partition("\n")
        if not separator:
            title, content = "none", text
        return f"title: {title} | text: {content}"
    return f"task: search result | query: {text}"


class GeminiChatProvider:
    """Trả lời bằng một khoá Gemini. An toàn đa luồng."""

    def __init__(
        self,
        api_key: str,
        model: str,
        http_client: httpx.Client | None = None,
        thinking_level: str | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        """`http_client`, `sleep` chỉ để kiểm thử gắn bộ trả lời giả và bỏ chờ; chạy thật để mặc định.
        `thinking_level` (`minimal`, `low`, `medium`, `high`) đặt mức suy nghĩ của mô hình có suy nghĩ; `None` = mặc
        định của mô hình."""
        options = types.HttpOptions(timeout=CHAT_TIMEOUT_MS, httpx_client=http_client)
        self._client = genai.Client(api_key=api_key, http_options=options)
        self._model = model
        self._thinking_level = thinking_level
        self._sleep = sleep

    @property
    def model_id(self) -> str:
        """Tên mô hình trả lời."""
        return self._model

    def answer(
        self, system: str, history: list[ChatTurn], prompt: str, functions: FunctionOptions | None = None
    ) -> ChatReply:
        """Một lượt trả lời: lịch sử, lời nhắc của lượt này rồi các vòng gọi hàm đã xong; hướng dẫn hệ thống tách
        riêng. Máy chủ tự chạy hàm — SDK không được tự gọi hàm nào."""
        contents = [types.Content(role=turn.role.value, parts=[types.Part(text=turn.text)]) for turn in history]
        contents.append(types.Content(role="user", parts=[types.Part(text=prompt)]))
        config = types.GenerateContentConfig(
            system_instruction=system, max_output_tokens=MAX_OUTPUT_TOKENS, temperature=CHAT_TEMPERATURE
        )
        if self._thinking_level is not None:
            config.thinking_config = types.ThinkingConfig(
                thinking_level=types.ThinkingLevel(self._thinking_level.upper())
            )
        if functions is not None:
            contents.extend(_round_contents(functions))
            config.tools = [types.Tool(function_declarations=[_declaration(spec) for spec in functions.specs])]
            modes = types.FunctionCallingConfigMode
            mode = modes.AUTO if functions.allow_calls else modes.NONE
            config.tool_config = types.ToolConfig(function_calling_config=types.FunctionCallingConfig(mode=mode))
            config.automatic_function_calling = types.AutomaticFunctionCallingConfig(disable=True)
        response = _call_with_server_retry(
            lambda: self._client.models.generate_content(model=self._model, contents=contents, config=config),
            self._sleep,
        )
        text, calls = _read_parts(response)
        if text.strip() == "" and not calls:
            raise LlmTemporaryError("Gemini trả câu trả lời rỗng")
        usage = response.usage_metadata
        sent_chars = len(system) + len(prompt) + sum(len(turn.text) for turn in history)
        input_tokens = sent_chars // CHARS_PER_TOKEN
        output_tokens = len(text) // CHARS_PER_TOKEN
        if usage is not None and usage.prompt_token_count is not None:
            input_tokens = usage.prompt_token_count
        if usage is not None and usage.candidates_token_count is not None:
            output_tokens = usage.candidates_token_count + (usage.thoughts_token_count or 0)
        return ChatReply(text=text, input_tokens=input_tokens, output_tokens=output_tokens, function_calls=calls)


def _declaration(spec: FunctionSpec) -> types.FunctionDeclaration:
    return types.FunctionDeclaration(
        name=spec.name, description=spec.description, parameters_json_schema=spec.parameters
    )


def _round_contents(functions: FunctionOptions) -> list[types.Content]:
    """Mỗi vòng gọi hàm thành hai tin: yêu cầu của mô hình (kèm chữ ký suy nghĩ nguyên văn) rồi kết quả của máy chủ."""
    contents: list[types.Content] = []
    for done in functions.rounds:
        call_parts = [
            types.Part(
                function_call=types.FunctionCall(id=call.call_id, name=call.name, args=call.arguments),
                thought_signature=call.signature,
            )
            for call in done.calls
        ]
        result_parts = [
            types.Part(function_response=types.FunctionResponse(id=call.call_id, name=call.name, response=result))
            for call, result in zip(done.calls, done.results, strict=True)
        ]
        contents.append(types.Content(role="model", parts=call_parts))
        contents.append(types.Content(role="user", parts=result_parts))
    return contents


def _read_parts(response: types.GenerateContentResponse) -> tuple[str, tuple[FunctionCall, ...]]:
    """Chữ và các yêu cầu gọi hàm của ứng viên đầu tiên — bỏ phần suy nghĩ."""
    candidates = response.candidates or []
    if not candidates or candidates[0].content is None:
        return "", ()
    texts: list[str] = []
    calls: list[FunctionCall] = []
    for part in candidates[0].content.parts or []:
        if part.function_call is not None and part.function_call.name:
            call = part.function_call
            arguments = dict(call.args or {})
            calls.append(FunctionCall(call.name or "", arguments, call.id, part.thought_signature))
        elif part.text and not part.thought:
            texts.append(part.text)
    return "".join(texts), tuple(calls)


def _call_with_server_retry[T](call: Callable[[], T], sleep: Callable[[float], None]) -> T:
    """Gọi Gemini; lỗi phía máy chủ thì chờ rồi thử lại theo `SERVER_RETRY_DELAYS`. Lỗi khác (quá hạn mức, khoá sai,
    hết thời gian chờ, mất mạng) không thử lại ở đây — đổi ngay thành lỗi tạm thời / vĩnh viễn.

    Raises:
        LlmTemporaryError: lỗi tạm thời, kể cả lỗi phía máy chủ còn lại sau lần thử cuối.
        LlmPermanentError: khoá sai, yêu cầu sai.
    """
    retries_done = 0
    while True:
        try:
            return call()
        except errors.ServerError as error:
            if retries_done >= len(SERVER_RETRY_DELAYS):
                raise _translate(error) from error
            delay = SERVER_RETRY_DELAYS[retries_done]
            retries_done += 1
            logger.warning(
                "Gemini lỗi phía máy chủ (%s) — thử lại lần %d sau %.0f giây", error.code, retries_done, delay
            )
            sleep(delay)
        except (errors.APIError, httpx.TransportError) as error:
            raise _translate(error) from error


def _translate(error: errors.APIError | httpx.TransportError) -> Exception:
    """Lỗi của SDK hay của mạng thành lỗi tạm thời / vĩnh viễn."""
    if isinstance(error, errors.APIError):
        return _classify(error)
    if isinstance(error, httpx.TimeoutException):
        return LlmTemporaryError(f"Gemini hết thời gian chờ: {error}", timed_out=True)
    return LlmTemporaryError(f"Không kết nối được Gemini: {error}")


def _classify(error: errors.APIError) -> Exception:
    """429, 408 và lỗi phía máy chủ là tạm thời; lỗi yêu cầu khác (khoá sai, mô hình sai) là vĩnh viễn. 429 ghi thêm
    hạn mức nào bị vượt (ngày hay phút) và khoảng chờ dịch vụ hẹn."""
    detail = f"Gemini trả lỗi {error.code}: {error.message}"
    if error.code == TOO_MANY_REQUESTS:
        details = _error_details(error)
        return LlmTemporaryError(
            detail, rate_limited=True, daily_quota=_is_daily_quota(details), retry_after=_retry_delay(details)
        )
    if error.code == REQUEST_TIMEOUT:
        return LlmTemporaryError(detail, timed_out=True)
    if isinstance(error, errors.ServerError):
        return LlmTemporaryError(detail)
    return LlmPermanentError(detail)


def _error_details(error: errors.APIError) -> list[dict[str, Any]]:
    """Các khối chi tiết của thân lỗi (QuotaFailure, RetryInfo…); thân lạ thì danh sách rỗng."""
    body = error.details if isinstance(error.details, dict) else {}
    inner = body.get("error", body)
    items = inner.get("details") if isinstance(inner, dict) else None
    if not isinstance(items, list):
        return []
    return [item for item in items if isinstance(item, dict)]


def _is_daily_quota(details: list[dict[str, Any]]) -> bool:
    """Có hạn mức ngày nào bị vượt không — tên hạn mức chứa `PerDay`, ví dụ
    `EmbedContentRequestsPerDayPerProjectPerModel-FreeTier`."""
    for item in details:
        for violation in item.get("violations") or []:
            if isinstance(violation, dict) and DAILY_QUOTA_MARK in str(violation.get("quotaId", "")):
                return True
    return False


def _retry_delay(details: list[dict[str, Any]]) -> timedelta | None:
    """Khoảng chờ ở khối RetryInfo, dạng `"18607s"`; không có hay sai dạng thì `None`."""
    for item in details:
        delay = item.get("retryDelay")
        if not isinstance(delay, str) or not delay.endswith("s"):
            continue
        try:
            return timedelta(seconds=float(delay.removesuffix("s")))
        except ValueError:
            return None
    return None


def _normalize(values: list[float]) -> list[float]:
    if len(values) != EMBEDDING_DIMENSIONS:
        raise LlmPermanentError(f"Gemini trả véc-tơ {len(values)} chiều, cần {EMBEDDING_DIMENSIONS}")
    length = math.sqrt(sum(value * value for value in values))
    if length == 0:
        return values
    return [value / length for value in values]


def _token_count(embeddings: list[types.ContentEmbedding], texts: list[str]) -> int:
    """Số token dịch vụ báo; không báo thì ước theo ký tự."""
    counts = [
        item.statistics.token_count
        for item in embeddings
        if item.statistics is not None and item.statistics.token_count is not None
    ]
    if counts and len(counts) == len(embeddings):
        return int(sum(counts))
    return sum(len(text) for text in texts) // CHARS_PER_TOKEN
