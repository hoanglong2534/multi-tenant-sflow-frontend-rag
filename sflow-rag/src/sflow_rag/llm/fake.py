"""Bộ nhúng và mô hình trả lời giả cho máy phát triển chưa có khoá Gemini và cho kiểm thử — không gọi mạng.

Bộ nhúng: véc-tơ tất định sinh từ các từ của chữ; chữ có nhiều từ chung thì véc-tơ gần nhau. Mô hình trả lời: chọn
đoạn tài liệu chung nhiều từ nhất với câu hỏi, trả câu gần nhất của đoạn đó kèm dấu trích dẫn; không có đoạn nào thì
nói không tìm thấy (không trích dẫn); được khai báo hàm tra cứu đơn thì đoán ý câu hỏi để yêu cầu gọi hàm rồi tóm tắt
kết quả. Kiểm thử cài trước lỗi (`fail_next`), câu trả lời (`reply_next`) hoặc yêu cầu gọi hàm (`call_next`).

Khoá riêng của doanh nghiệp ở máy phát triển: bộ giả coi khoá bắt đầu bằng `AIza` hoặc `AQ.` (hai dạng khoá Google AI
Studio cấp) là hợp lệ; khoá khác bị "dịch vụ" từ chối như khoá sai.
"""

import hashlib
import math
import re
import threading
from typing import Any

from sflow_rag.common.text import strip_accents
from sflow_rag.ingestion.limits import CHARS_PER_TOKEN
from sflow_rag.llm.chat import DOCUMENT_TAG, ChatReply, ChatTurn, FunctionCall, FunctionOptions
from sflow_rag.llm.embedding import EMBEDDING_DIMENSIONS, EmbeddingBatch, LlmPermanentError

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

ACCEPTED_KEY_PREFIXES = ("AIza", "AQ.")
"""Khoá riêng bắt đầu bằng một trong các tiền tố này thì bộ giả coi là hợp lệ — `AIza…` là dạng cũ, `AQ.…` là dạng
Google AI Studio cấp từ cuối 2026."""

REJECTED_KEY_DETAIL = "dịch vụ giả từ chối khoá (khoá không bắt đầu bằng AIza hay AQ.)"
"""Chi tiết lỗi khi bộ giả từ chối khoá."""


def fake_key_accepted(api_key: str) -> bool:
    """Bộ giả có nhận khoá này không — giả lập dịch vụ thật từ chối khoá sai."""
    return api_key.startswith(ACCEPTED_KEY_PREFIXES)


class FakeEmbeddingProvider:
    """Bộ nhúng giả. An toàn đa luồng."""

    def __init__(self, rejected: bool = False) -> None:
        """`rejected` giả lập khoá bị dịch vụ từ chối: mọi lần gọi báo lỗi vĩnh viễn."""
        self.rejected = rejected
        self.calls = 0
        """Số lần đã gọi nhúng — kiểm thử dùng để biết có gọi dịch vụ hay không."""
        self.last_deadline: float | None = None
        """Mốc hạn của lần nhúng câu hỏi cuối."""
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
        if self.rejected:
            raise LlmPermanentError(REJECTED_KEY_DETAIL)
        tokens = sum(len(text) for text in texts) // CHARS_PER_TOKEN
        return EmbeddingBatch(vectors=[fake_vector(text) for text in texts], input_tokens=tokens)

    def embed_query(self, text: str, *, deadline: float | None = None) -> EmbeddingBatch:
        """Véc-tơ của câu hỏi — cùng cách tính với đoạn tài liệu; lỗi đã cài thì ném lỗi đó. Bộ giả trả ngay nên chỉ
        ghi lại `deadline`."""
        self.last_deadline = deadline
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
    """Mô hình trả lời giả. An toàn đa luồng; ghi lại lượt gọi cuối để kiểm thử xem lời nhắc.

    Khi được khai báo hàm, bộ giả đoán ý câu hỏi như một mô hình thật: có mã đơn → xem chi tiết đơn; "chờ tôi xử lý" →
    việc chờ; "đơn" kèm từ chỉ đơn vị → đơn của đơn vị; "đơn của tôi", "đến đâu"… → đơn của tôi. Có kết quả hàm thì
    tóm tắt kết quả đó, nêu mã đơn.
    """

    def __init__(self, rejected: bool = False) -> None:
        """`rejected` giả lập khoá bị dịch vụ từ chối: mọi lần gọi báo lỗi vĩnh viễn."""
        self.rejected = rejected
        self.calls = 0
        """Số lần đã gọi."""
        self.last_system = ""
        """Hướng dẫn hệ thống của lượt gọi cuối."""
        self.last_history: list[ChatTurn] = []
        """Lịch sử của lượt gọi cuối."""
        self.last_prompt = ""
        """Lời nhắc của lượt gọi cuối."""
        self.last_functions: FunctionOptions | None = None
        """Các hàm và vòng gọi hàm của lượt gọi cuối."""
        self.last_deadline: float | None = None
        """Mốc hạn của lượt gọi cuối."""
        self._planned: list[Exception | str | FunctionCall] = []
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

    def call_next(self, *calls: FunctionCall) -> None:
        """Các lần gọi kế tiếp lần lượt yêu cầu gọi đúng các hàm này — để thử tham số lạ, hàm không có."""
        with self._lock:
            self._planned.extend(calls)

    def answer(
        self,
        system: str,
        history: list[ChatTurn],
        prompt: str,
        functions: FunctionOptions | None = None,
        *,
        deadline: float | None = None,
    ) -> ChatReply:
        """Câu trả lời / yêu cầu gọi hàm / lỗi đã cài; không cài thì yêu cầu gọi hàm theo ý câu hỏi, tóm tắt kết quả
        hàm, hoặc câu của đoạn gần câu hỏi nhất kèm dấu trích dẫn. Bộ giả trả ngay nên chỉ ghi lại `deadline`."""
        with self._lock:
            self.calls += 1
            self.last_system, self.last_history, self.last_prompt = system, list(history), prompt
            self.last_functions = functions
            self.last_deadline = deadline
            planned = self._planned.pop(0) if self._planned else None
        if isinstance(planned, Exception):
            raise planned
        if self.rejected:
            raise LlmPermanentError(REJECTED_KEY_DETAIL)
        tokens_in = (len(system) + len(prompt) + sum(len(turn.text) for turn in history)) // CHARS_PER_TOKEN
        call = planned if isinstance(planned, FunctionCall) else None
        if call is None and planned is None and functions is not None:
            call = _wanted_call(prompt, functions)
        if call is not None and functions is not None and functions.allow_calls:
            return ChatReply(text="", input_tokens=tokens_in, output_tokens=0, function_calls=(call,))
        text = planned if isinstance(planned, str) else _reply_text(prompt, functions)
        return ChatReply(text=text, input_tokens=tokens_in, output_tokens=len(text) // CHARS_PER_TOKEN)


TICKET_CODE = re.compile(r"\b[A-Z0-9][A-Z0-9_-]{1,29}-\d{6}-\d{4}\b", re.IGNORECASE)
"""Mã đơn dạng `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`; mã mẫu có thể chứa `-` và bắt đầu bằng chữ số."""

PENDING_PHRASES = ("cho toi xu ly", "cho toi duyet", "viec dang cho", "viec cho toi", "can toi duyet", "dang cho toi")
"""Cụm (đã bỏ dấu) của câu hỏi việc đang chờ mình."""

DEPARTMENT_WORDS = re.compile(r"\b(don vi|phong|bo phan|nhom|cap duoi|nhan vien)\b")
"""Từ chỉ đơn vị — câu hỏi về đơn có từ này là hỏi đơn của đơn vị."""

OWN_TICKET_PHRASES = ("cua toi", "cua minh", "toi gui", "den dau", "tinh trang", "trang thai", "duyet chua", "don cua")
"""Dấu hiệu câu hỏi về đơn của chính mình — gồm cả "đơn của <người khác>": danh tính lấy từ phiên, không từ câu hỏi."""

TICKET_WORD = re.compile(r"\bdon\b(?! vi)")
"""Chữ "đơn" đứng riêng — không tính "đơn vị"."""


def _wanted_call(prompt: str, functions: FunctionOptions) -> FunctionCall | None:
    """Hàm bộ giả muốn gọi theo ý câu hỏi; `None` khi đã có kết quả hàm, hết lượt gọi hàm hoặc không phải câu hỏi về
    đơn. Tên hàm là tên được khai báo — bộ giả chỉ chọn trong số đó."""
    if functions.rounds or not functions.allow_calls:
        return None
    question = _question_of(prompt)
    plain = " ".join(strip_accents(question).split())
    code = TICKET_CODE.search(question)
    if code is not None:
        wanted = FunctionCall("TICKET_DETAIL", {"ticketCode": code.group(0).upper()})
    elif any(phrase in plain for phrase in PENDING_PHRASES):
        wanted = FunctionCall("MY_PENDING_STEPS", {})
    elif TICKET_WORD.search(plain) is None:
        return None
    elif DEPARTMENT_WORDS.search(plain) is not None and "toi la " not in plain:
        wanted = FunctionCall("DEPARTMENT_TICKETS", {})
    elif any(phrase in plain for phrase in OWN_TICKET_PHRASES) or "toi la " in plain:
        wanted = FunctionCall("MY_TICKETS", {})
    else:
        return None
    declared = {spec.name for spec in functions.specs}
    return wanted if wanted.name in declared else None


def _reply_text(prompt: str, functions: FunctionOptions | None) -> str:
    """Có kết quả hàm thì tóm tắt nó; không thì trả lời từ đoạn tài liệu."""
    if functions is not None and functions.rounds:
        results = [result for done in functions.rounds for result in done.results]
        return " ".join(_summarize(result) for result in results)
    return _grounded_reply(prompt)


def _summarize(result: dict[str, Any]) -> str:
    """Một câu tóm tắt kết quả một hàm tra cứu đơn."""
    if "tickets" in result:
        tickets = result["tickets"]
        if not tickets:
            return "Không tìm thấy đơn nào phù hợp."
        listed = "; ".join(f"{item['ticketCode'] or 'bản nháp'} ({item['status']})" for item in tickets)
        return f"Tìm thấy {len(tickets)} đơn: {listed}."
    ticket = result.get("ticket")
    if ticket is None:
        return "Không tìm thấy đơn này."
    return f"Đơn {ticket['ticketCode']}: {ticket['status']}."


def _question_of(prompt: str) -> str:
    # Dòng câu hỏi thật là dòng cuối — chữ tài liệu cũng có thể có dòng bắt đầu bằng "Câu hỏi:"
    question_lines = QUESTION_LINE.findall(prompt)
    return question_lines[-1] if question_lines else prompt


def _words(text: str) -> set[str]:
    return set(WORD.findall(strip_accents(text)))


def _grounded_reply(prompt: str) -> str:
    """Câu của đoạn tài liệu chung nhiều từ nhất với câu hỏi, kèm `[n]` của đoạn đó."""
    question_words = _words(_question_of(prompt))
    best: tuple[int, int, str] | None = None
    for number, content in DOCUMENT_BLOCK.findall(prompt):
        for sentence in SENTENCE_END.split(content):
            overlap = len(question_words & _words(sentence))
            if sentence.strip() and (best is None or overlap > best[0]):
                best = (overlap, int(number), sentence.strip())
    if best is None or best[0] == 0:
        return NOT_FOUND_TEXT
    return f"Theo tài liệu: {best[2]} [{best[1]}]"
