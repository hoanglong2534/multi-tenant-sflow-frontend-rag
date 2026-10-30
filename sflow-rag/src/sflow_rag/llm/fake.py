"""Bộ nhúng và mô hình trả lời giả cho máy phát triển chưa có khoá Gemini và cho kiểm thử — không gọi mạng.

Bộ nhúng: véc-tơ tất định sinh từ các từ của chữ; chữ có nhiều từ chung thì véc-tơ gần nhau. Mô hình trả lời: chọn
đoạn tài liệu chung nhiều từ nhất với câu hỏi, trả câu gần nhất của đoạn đó kèm dấu trích dẫn; không có đoạn nào thì
nói không tìm thấy (không trích dẫn). Kiểm thử cài trước lỗi (`fail_next`) hoặc câu trả lời (`reply_next`).
"""

import hashlib
import math
import re
import threading

from sflow_rag.ingestion.limits import CHARS_PER_TOKEN
from sflow_rag.ingestion.text_tools import strip_accents
from sflow_rag.llm.chat import DOCUMENT_TAG, ChatReply, ChatTurn
from sflow_rag.llm.embedding import EMBEDDING_DIMENSIONS, EmbeddingBatch

FAKE_MODEL_ID = "fake-embedding"
"""Tên mô hình giả — phiên bản chỉ mục khác bản Gemini nên hai loại véc-tơ không bao giờ bị so lẫn."""

FAKE_CHAT_MODEL_ID = "fake-chat"
"""Tên mô hình trả lời giả."""

WORD = re.compile(r"\w+")
"""Một từ: chuỗi chữ cái, chữ số."""

DOCUMENT_BLOCK = re.compile(rf'<{DOCUMENT_TAG} id="(\d+)"[^>]*>(.*?)</{DOCUMENT_TAG}>', re.DOTALL)
"""Một đoạn tài liệu trong lời nhắc."""

QUESTION_LINE = re.compile(r"^Câu hỏi: (.*)$", re.MULTILINE)
"""Dòng câu hỏi ở cuối lời nhắc."""

SENTENCE_END = re.compile(r"(?<=[.!?;:])\s+|\n+")
"""Chỗ tách câu trong một đoạn."""

NOT_FOUND_TEXT = "Tôi không tìm thấy thông tin này trong tài liệu được cung cấp."
"""Câu bộ giả trả khi không có đoạn tài liệu nào — không trích dẫn nên máy chủ thay bằng lời từ chối."""


class FakeEmbeddingProvider:
    """Bộ nhúng giả. An toàn đa luồng."""

    def __init__(self) -> None:
        self.calls = 0
        """Số lần đã gọi nhúng — kiểm thử dùng để biết có gọi dịch vụ hay không."""
        self._planned_errors: list[Exception] = []
        self._lock = threading.Lock()

    @property
    def model_id(self) -> str:
        """Tên mô hình giả."""
        return FAKE_MODEL_ID

    def fail_next(self, *errors: Exception) -> None:
        """Các lần gọi kế tiếp lần lượt ném các lỗi này rồi mới chạy bình thường."""
        with self._lock:
            self._planned_errors.extend(errors)

    def embed_documents(self, texts: list[str]) -> EmbeddingBatch:
        """Véc-tơ của từng chữ; lỗi đã cài thì ném lỗi đó."""
        with self._lock:
            self.calls += 1
            error = self._planned_errors.pop(0) if self._planned_errors else None
        if error is not None:
            raise error
        tokens = sum(len(text) for text in texts) // CHARS_PER_TOKEN
        return EmbeddingBatch(vectors=[fake_vector(text) for text in texts], input_tokens=tokens)

    def embed_query(self, text: str) -> EmbeddingBatch:
        """Véc-tơ của câu hỏi — cùng cách tính với đoạn tài liệu; lỗi đã cài thì ném lỗi đó."""
        return self.embed_documents([text])


def fake_vector(text: str) -> list[float]:
    """Véc-tơ độ dài 1: mỗi từ (đã bỏ dấu, viết thường) cộng 1 vào một chiều chọn theo băm của từ."""
    values = [0.0] * EMBEDDING_DIMENSIONS
    for word in WORD.findall(strip_accents(text)):
        digest = hashlib.blake2b(word.encode(), digest_size=4).digest()
        values[int.from_bytes(digest) % EMBEDDING_DIMENSIONS] += 1.0
    length = math.sqrt(sum(value * value for value in values))
    if length == 0:
        values[0] = 1.0
        return values
    return [value / length for value in values]


class FakeChatProvider:
    """Mô hình trả lời giả. An toàn đa luồng; ghi lại lượt gọi cuối để kiểm thử xem lời nhắc."""

    def __init__(self) -> None:
        self.calls = 0
        """Số lần đã gọi."""
        self.last_system = ""
        """Hướng dẫn hệ thống của lượt gọi cuối."""
        self.last_history: list[ChatTurn] = []
        """Lịch sử của lượt gọi cuối."""
        self.last_prompt = ""
        """Lời nhắc của lượt gọi cuối."""
        self._planned: list[Exception | str] = []
        self._lock = threading.Lock()

    @property
    def model_id(self) -> str:
        """Tên mô hình giả."""
        return FAKE_CHAT_MODEL_ID

    def fail_next(self, *errors: Exception) -> None:
        """Các lần gọi kế tiếp lần lượt ném các lỗi này."""
        with self._lock:
            self._planned.extend(errors)

    def reply_next(self, *texts: str) -> None:
        """Các lần gọi kế tiếp lần lượt trả đúng các câu này — để thử hậu kiểm trích dẫn, lọc định dạng."""
        with self._lock:
            self._planned.extend(texts)

    def answer(self, system: str, history: list[ChatTurn], prompt: str) -> ChatReply:
        """Câu trả lời đã cài, lỗi đã cài, hoặc câu của đoạn gần câu hỏi nhất kèm dấu trích dẫn."""
        with self._lock:
            self.calls += 1
            self.last_system, self.last_history, self.last_prompt = system, list(history), prompt
            planned = self._planned.pop(0) if self._planned else None
        if isinstance(planned, Exception):
            raise planned
        text = planned if planned is not None else _grounded_reply(prompt)
        tokens_in = (len(system) + len(prompt) + sum(len(turn.text) for turn in history)) // CHARS_PER_TOKEN
        return ChatReply(text=text, input_tokens=tokens_in, output_tokens=len(text) // CHARS_PER_TOKEN)


def _words(text: str) -> set[str]:
    return set(WORD.findall(strip_accents(text)))


def _grounded_reply(prompt: str) -> str:
    """Câu của đoạn tài liệu chung nhiều từ nhất với câu hỏi, kèm `[n]` của đoạn đó."""
    # Dòng câu hỏi thật là dòng cuối — chữ tài liệu cũng có thể có dòng bắt đầu bằng "Câu hỏi:"
    question_lines = QUESTION_LINE.findall(prompt)
    question_words = _words(question_lines[-1] if question_lines else prompt)
    best: tuple[int, int, str] | None = None
    for number, content in DOCUMENT_BLOCK.findall(prompt):
        for sentence in SENTENCE_END.split(content):
            overlap = len(question_words & _words(sentence))
            if sentence.strip() and (best is None or overlap > best[0]):
                best = (overlap, int(number), sentence.strip())
    if best is None or best[0] == 0:
        return NOT_FOUND_TEXT
    return f"Theo tài liệu: {best[2]} [{best[1]}]"
