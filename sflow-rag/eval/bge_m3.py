"""Bộ nhúng bge-m3 chạy trên máy (sentence-transformers, CPU) — chỉ để so với mô hình nhúng của Gemini trong thực
nghiệm, không triển khai. Véc-tơ 1.024 chiều, đã chuẩn hoá độ dài 1; bge-m3 không phân biệt câu hỏi với đoạn tài liệu
nên hai loại nhúng như nhau."""

import threading
import time
from typing import TYPE_CHECKING

from sflow_rag.ingestion.limits import CHARS_PER_TOKEN
from sflow_rag.llm.embedding import EmbeddingBatch

if TYPE_CHECKING:
    from sentence_transformers import SentenceTransformer

MODEL_NAME = "BAAI/bge-m3"
"""Tên mô hình trên Hugging Face."""

DIMENSIONS = 1024
"""Số chiều véc-tơ của bge-m3."""

ENCODE_BATCH = 8
"""Số đoạn mã hoá cùng lúc trên CPU."""

MAX_SEQUENCE_TOKENS = 1024
"""Cắt chữ dài hơn chừng này token — đoạn dài nhất của dự án khoảng 512 token."""


class BgeM3EmbeddingProvider:
    """Bộ nhúng bge-m3. Nạp mô hình lười ở lần gọi đầu (khoảng 2,2 GB, tải về thư mục đệm của Hugging Face)."""

    dimensions = DIMENSIONS

    def __init__(self) -> None:
        self._model: SentenceTransformer | None = None
        self._lock = threading.Lock()
        self.load_seconds = 0.0
        """Thời gian nạp mô hình, giây — ghi vào báo cáo để tách khỏi thời gian nhúng."""

    @property
    def model_id(self) -> str:
        """Tên mô hình ghi vào phiên bản chỉ mục."""
        return "bge-m3"

    def embed_documents(self, texts: list[str]) -> EmbeddingBatch:
        """Nhúng một lô đoạn tài liệu."""
        vectors = self._encode(texts)
        return EmbeddingBatch(vectors=vectors, input_tokens=sum(len(text) for text in texts) // CHARS_PER_TOKEN)

    def embed_query(self, text: str, *, deadline: float | None = None) -> EmbeddingBatch:
        """Nhúng một câu hỏi; mô hình chạy tại máy nên bỏ qua `deadline`."""
        return self.embed_documents([text])

    def _encode(self, texts: list[str]) -> list[list[float]]:
        model = self._loaded()
        encoded = model.encode(texts, batch_size=ENCODE_BATCH, normalize_embeddings=True, convert_to_numpy=True)
        return [[float(value) for value in row] for row in encoded]

    def _loaded(self) -> "SentenceTransformer":
        with self._lock:
            if self._model is None:
                from sentence_transformers import SentenceTransformer  # nạp lười: thư viện nặng, chỉ khi chọn bge-m3

                started = time.monotonic()
                self._model = SentenceTransformer(MODEL_NAME, device="cpu")
                self._model.max_seq_length = MAX_SEQUENCE_TOKENS
                self.load_seconds = time.monotonic() - started
            return self._model
