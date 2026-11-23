"""Mô hình chấm của bộ đánh giá: đọc câu hỏi, ý chính kỳ vọng, câu trả lời của trợ lý và các đoạn nguồn đã trích, rồi
chấm hai việc — câu trả lời có đúng ý chính không, và mỗi dấu trích dẫn `[n]` có được đúng đoạn số n chứng minh không.

Chỉ dùng trong bộ đánh giá. Mô hình chấm nên mạnh hơn mô hình trả lời; lượt chấm lỗi không làm hỏng lần chạy — câu đó
ghi "không chấm được" và không tính vào tỉ lệ.
"""

import json
import re
import sys
from dataclasses import dataclass, field

import httpx
from google import genai
from google.genai import errors, types

from eval.pacing import CHAT_PER_MINUTE, MAX_RETRIES, RATE_LIMITED_WAIT_SECONDS, _MinuteBudget, _sleep

CITATION = re.compile(r"\[(\d{1,3})\]")
"""Một dấu trích dẫn."""

JUDGE_INSTRUCTION = """Bạn là người chấm câu trả lời của một trợ lý tra cứu quy định nội bộ. Chấm khắt khe, chỉ \
dựa vào chữ được cung cấp, không dùng kiến thức bên ngoài.

Việc 1 — "correctness": so câu trả lời với Ý CHÍNH KỲ VỌNG.
- "CORRECT": có đủ ý chính, không có thông tin sai.
- "PARTIAL": đúng nhưng thiếu một phần ý chính.
- "WRONG": sai ý chính, mâu thuẫn, hoặc nói không tìm thấy thông tin.

Việc 2 — "citations": với MỖI dấu [n] trong câu trả lời theo thứ tự xuất hiện, lấy phần câu đứng ngay trước dấu đó \
(từ đầu câu hoặc từ dấu trích dẫn trước, tới dấu này). "supported" = true khi ĐOẠN NGUỒN số n nói rõ thông tin đó \
(được diễn đạt lại); false khi thông tin đó không có trong đoạn n (kể cả khi nó có ở đoạn khác). Ghi "claim" ngắn gọn.

Trả về đúng một đối tượng JSON:
{"correctness": "CORRECT|PARTIAL|WRONG", "citations": [{"n": 1, "claim": "...", "supported": true}]}"""
"""Hướng dẫn của mô hình chấm."""

JUDGE_PER_MINUTE = CHAT_PER_MINUTE
"""Lượt chấm mỗi phút — chấm chạy sau khi đã hỏi xong mọi câu nên dùng trọn ngân sách phút."""

JUDGE_TIMEOUT_MS = 60_000
"""Một lượt chấm chờ tối đa chừng này — mô hình quá tải có thể treo rất lâu."""


@dataclass
class Verdict:
    """Kết quả chấm một câu trả lời."""

    correctness: str | None
    """`CORRECT`, `PARTIAL`, `WRONG`; `None` khi không chấm được."""
    citations: list[dict[str, object]] = field(default_factory=list)
    """Mỗi dấu `[n]`: `n`, `claim`, `supported`."""
    error: str | None = None
    """Lý do không chấm được."""

    @property
    def marks(self) -> int:
        """Số dấu trích dẫn đã chấm."""
        return len(self.citations)

    @property
    def supported_marks(self) -> int:
        """Số dấu trích dẫn được đoạn của nó chứng minh."""
        return sum(1 for item in self.citations if item.get("supported") is True)


class Judge:
    """Gọi mô hình chấm có giữ nhịp, gọi lại khi 429 / quá tải."""

    def __init__(self, api_key: str, model: str) -> None:
        self.model = model
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=JUDGE_TIMEOUT_MS))
        self._graded = 0
        self._budget = _MinuteBudget(JUDGE_PER_MINUTE)

    def grade(self, question: str, expected: str, answer: str, sources: list[dict[str, object]]) -> Verdict:
        """Chấm một câu trả lời có nguồn. `sources` là danh sách nguồn trả về cho giao diện (`index`, `excerpt`)."""
        blocks = "\n\n".join(f"ĐOẠN NGUỒN {source['index']}:\n{source['excerpt']}" for source in sources)
        prompt = f"CÂU HỎI: {question}\n\nÝ CHÍNH KỲ VỌNG: {expected}\n\nCÂU TRẢ LỜI:\n{answer}\n\n{blocks}"
        config = types.GenerateContentConfig(
            system_instruction=JUDGE_INSTRUCTION, response_mime_type="application/json", temperature=0
        )
        self._graded += 1
        print(f"[chấm] câu thứ {self._graded}", file=sys.stderr, flush=True)
        for attempt in range(MAX_RETRIES + 1):
            self._budget.take(1)
            try:
                response = self._client.models.generate_content(model=self.model, contents=prompt, config=config)
                return _parse(response.text or "", answer)
            except errors.APIError as error:
                retryable = error.code in (429, 500, 503, 504)
                if not retryable or attempt == MAX_RETRIES:
                    return Verdict(correctness=None, error=f"{error.code} {error.message}")
                _sleep(RATE_LIMITED_WAIT_SECONDS if error.code == 429 else 5.0)
            except httpx.TransportError as error:
                if attempt == MAX_RETRIES:
                    return Verdict(correctness=None, error=f"hết thời gian chờ / lỗi mạng: {error}")
                _sleep(5.0)
        return Verdict(correctness=None, error="hết lượt gọi lại")  # pragma: no cover


def _parse(raw: str, answer: str) -> Verdict:
    """Đọc JSON của mô hình chấm; số dấu chấm được phải khớp số dấu trong câu trả lời, không thì coi như không chấm."""
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return Verdict(correctness=None, error=f"JSON hỏng: {raw[:120]!r}")
    correctness = data.get("correctness")
    citations = [item for item in data.get("citations") or [] if isinstance(item, dict)]
    if correctness not in ("CORRECT", "PARTIAL", "WRONG"):
        return Verdict(correctness=None, error=f"thiếu correctness: {raw[:120]!r}")
    expected_marks = len(CITATION.findall(answer))
    if len(citations) != expected_marks:
        # Mô hình chấm gộp hay bỏ dấu: giữ phần đúng/sai, bỏ phần chấm trích dẫn của câu này
        return Verdict(correctness=correctness, citations=[], error=f"chấm {len(citations)}/{expected_marks} dấu")
    return Verdict(correctness=correctness, citations=citations)
