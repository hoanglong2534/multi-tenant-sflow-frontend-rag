"""Bộ nhúng giả cho máy phát triển chưa có khoá Gemini và cho kiểm thử: véc-tơ tất định sinh từ các từ của chữ, không
gọi mạng. Chữ có nhiều từ chung thì véc-tơ gần nhau — đủ để thử truy xuất ở mức thô.

Kiểm thử cài trước lỗi cho các lần gọi tới (`fail_next`) để thử nhánh thử lại.
"""

import hashlib
import math
import re
import threading

from sflow_rag.ingestion.limits import CHARS_PER_TOKEN
from sflow_rag.ingestion.text_tools import strip_accents
from sflow_rag.llm.embedding import EMBEDDING_DIMENSIONS, EmbeddingBatch

FAKE_MODEL_ID = "fake-embedding"
"""Tên mô hình giả — phiên bản chỉ mục khác bản Gemini nên hai loại véc-tơ không bao giờ bị so lẫn."""

WORD = re.compile(r"\w+")
"""Một từ: chuỗi chữ cái, chữ số."""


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
