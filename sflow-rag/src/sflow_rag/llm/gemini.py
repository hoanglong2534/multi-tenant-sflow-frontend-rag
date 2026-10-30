"""Bộ nhúng và mô hình trả lời gọi Gemini qua SDK chính thức `google-genai`.

Véc-tơ cắt còn 768 chiều rồi chuẩn hoá về độ dài 1 — bản cắt ngắn của Gemini không tự chuẩn hoá, mà so khoảng cách
cô-sin cần véc-tơ cùng thang. Loại tác vụ "tài liệu" cho đoạn tri thức, "câu hỏi" cho câu người dùng hỏi. Mô hình
trả lời gọi một lượt `generate_content`, trần 800 token ra, chờ tối đa 20 giây để kịp trần 30 giây của giao diện.
"""

import math

import httpx
from google import genai
from google.genai import errors, types

from sflow_rag.ingestion.limits import CHARS_PER_TOKEN
from sflow_rag.llm.chat import MAX_OUTPUT_TOKENS, ChatReply, ChatTurn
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

DOCUMENT_TASK = "RETRIEVAL_DOCUMENT"
"""Loại tác vụ khi nhúng đoạn tài liệu."""

QUERY_TASK = "RETRIEVAL_QUERY"
"""Loại tác vụ khi nhúng câu hỏi để tìm đoạn tài liệu."""


class GeminiEmbeddingProvider:
    """Nhúng bằng một khoá Gemini. An toàn đa luồng (SDK dùng một kết nối HTTP giữ sẵn)."""

    def __init__(self, api_key: str, model: str, http_client: httpx.Client | None = None) -> None:
        """`http_client` chỉ để kiểm thử gắn bộ trả lời giả; chạy thật để trống."""
        options = types.HttpOptions(timeout=REQUEST_TIMEOUT_MS, httpx_client=http_client)
        self._client = genai.Client(api_key=api_key, http_options=options)
        self._model = model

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
        config = types.EmbedContentConfig(task_type=task_type, output_dimensionality=EMBEDDING_DIMENSIONS)
        contents = [types.Content(parts=[types.Part(text=text)]) for text in texts]
        try:
            response = self._client.models.embed_content(model=self._model, contents=contents, config=config)
        except (errors.APIError, httpx.TransportError) as error:
            raise _translate(error) from error
        embeddings = response.embeddings or []
        if len(embeddings) != len(texts):
            raise LlmTemporaryError(f"Gemini trả {len(embeddings)} véc-tơ cho {len(texts)} đoạn")
        vectors = [_normalize(embedding.values or []) for embedding in embeddings]
        return EmbeddingBatch(vectors=vectors, input_tokens=_token_count(embeddings, texts))


class GeminiChatProvider:
    """Trả lời bằng một khoá Gemini. An toàn đa luồng."""

    def __init__(self, api_key: str, model: str, http_client: httpx.Client | None = None) -> None:
        """`http_client` chỉ để kiểm thử gắn bộ trả lời giả; chạy thật để trống."""
        options = types.HttpOptions(timeout=CHAT_TIMEOUT_MS, httpx_client=http_client)
        self._client = genai.Client(api_key=api_key, http_options=options)
        self._model = model

    @property
    def model_id(self) -> str:
        """Tên mô hình trả lời."""
        return self._model

    def answer(self, system: str, history: list[ChatTurn], prompt: str) -> ChatReply:
        """Một lượt trả lời: lịch sử rồi lời nhắc của lượt này, hướng dẫn hệ thống tách riêng."""
        contents = [types.Content(role=turn.role.value, parts=[types.Part(text=turn.text)]) for turn in history]
        contents.append(types.Content(role="user", parts=[types.Part(text=prompt)]))
        config = types.GenerateContentConfig(
            system_instruction=system, max_output_tokens=MAX_OUTPUT_TOKENS, temperature=CHAT_TEMPERATURE
        )
        try:
            response = self._client.models.generate_content(model=self._model, contents=contents, config=config)
        except (errors.APIError, httpx.TransportError) as error:
            raise _translate(error) from error
        text = response.text or ""
        if text.strip() == "":
            raise LlmTemporaryError("Gemini trả câu trả lời rỗng")
        usage = response.usage_metadata
        sent_chars = len(system) + len(prompt) + sum(len(turn.text) for turn in history)
        input_tokens = sent_chars // CHARS_PER_TOKEN
        output_tokens = len(text) // CHARS_PER_TOKEN
        if usage is not None and usage.prompt_token_count is not None:
            input_tokens = usage.prompt_token_count
        if usage is not None and usage.candidates_token_count is not None:
            output_tokens = usage.candidates_token_count + (usage.thoughts_token_count or 0)
        return ChatReply(text=text, input_tokens=input_tokens, output_tokens=output_tokens)


def _translate(error: errors.APIError | httpx.TransportError) -> Exception:
    """Lỗi của SDK hay của mạng thành lỗi tạm thời / vĩnh viễn."""
    if isinstance(error, errors.APIError):
        return _classify(error)
    if isinstance(error, httpx.TimeoutException):
        return LlmTemporaryError(f"Gemini hết thời gian chờ: {error}", timed_out=True)
    return LlmTemporaryError(f"Không kết nối được Gemini: {error}")


def _classify(error: errors.APIError) -> Exception:
    """429, 408 và lỗi phía máy chủ là tạm thời; lỗi yêu cầu khác (khoá sai, mô hình sai) là vĩnh viễn."""
    detail = f"Gemini trả lỗi {error.code}: {error.message}"
    if error.code == TOO_MANY_REQUESTS:
        return LlmTemporaryError(detail, rate_limited=True)
    if error.code == REQUEST_TIMEOUT:
        return LlmTemporaryError(detail, timed_out=True)
    if isinstance(error, errors.ServerError):
        return LlmTemporaryError(detail)
    return LlmPermanentError(detail)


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
