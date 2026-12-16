"""Truy xuất các đoạn có căn cứ cho một câu hỏi, theo đúng phạm vi đọc của người hỏi.

Phạm vi đọc dựng từ hồ sơ quyền của chính người hỏi (đơn vị lên tới gốc, vai trò, quyền quản lý kho) — không bao giờ
từ nội dung câu hỏi. "Không có tài liệu nào nói tới" và "có nhưng người hỏi không được đọc" cùng ra danh sách rỗng, để
câu từ chối như nhau và không lộ tài liệu cấm có tồn tại.
"""

from dataclasses import dataclass

from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.llm.embedding import EmbeddingProvider
from sflow_rag.security.reader_scope import reader_scope
from sflow_rag.tenancy.pools import TenantConnection
from sflow_rag.vectorstore.authorized import AuthorizedChunk
from sflow_rag.vectorstore.pg_vector_store import VectorQuery, search


@dataclass(frozen=True)
class RetrievalSettings:
    """Tham số truy xuất, đọc từ cấu hình."""

    top_k: int
    """Số đoạn đưa cho mô hình."""
    candidates: int
    """Số ứng viên mỗi danh sách trước khi cắt còn `top_k`."""
    min_similarity: float
    """Ngưỡng có căn cứ: đoạn giống câu hỏi nhất phải đạt độ giống cô-sin này, không thì coi như không có tài liệu."""
    hybrid: bool
    """Tìm kết hợp từ khoá."""


@dataclass(frozen=True)
class RetrievalResult:
    """Kết quả truy xuất một câu hỏi."""

    chunks: list[AuthorizedChunk]
    """Đoạn có căn cứ, giống câu hỏi nhất trước; rỗng khi không đạt ngưỡng."""
    best_similarity: float | None
    """Độ giống của đoạn gần nhất trong phạm vi đọc, kể cả khi không đạt ngưỡng; `None` khi không có đoạn nào."""
    threshold: float
    """Ngưỡng có căn cứ đã áp."""
    query_tokens: int
    """Số token của lượt nhúng câu hỏi — để ghi mức dùng."""

    @property
    def grounded(self) -> bool:
        """Có đoạn đạt ngưỡng để trả lời."""
        return bool(self.chunks)


@dataclass(frozen=True)
class EmbeddedQuestion:
    """Câu hỏi đã nhúng, chờ tìm đoạn trong CSDL."""

    text: str
    """Câu dùng để tìm — cũng dùng cho phần tìm theo từ khoá."""
    vector: list[float]
    """Véc-tơ của câu."""
    tokens: int
    """Số token của lượt nhúng — để ghi mức dùng."""


class Retriever:
    """Bộ truy xuất dùng chung cả tiến trình; mọi thứ của một câu hỏi truyền qua tham số.

    Bộ nhúng truyền lúc dựng là bộ dùng khoá nền tảng; doanh nghiệp có khoá riêng thì truyền bộ nhúng của khoá đó ở
    từng lượt — cùng mô hình nhúng nên cùng phiên bản chỉ mục.
    """

    def __init__(self, embedder: EmbeddingProvider, index_version: str, settings: RetrievalSettings) -> None:
        self._embedder = embedder
        self._settings = settings
        self.index_version = index_version
        """Phiên bản chỉ mục của véc-tơ câu hỏi — chỉ so với đoạn cùng phiên bản."""

    def retrieve(
        self,
        connection: TenantConnection,
        profile: AccessProfile,
        question: str,
        embedder: EmbeddingProvider | None = None,
    ) -> RetrievalResult:
        """Đoạn có căn cứ cho câu hỏi trên CSDL của doanh nghiệp người hỏi; `embedder` bỏ trống thì dùng khoá nền
        tảng. Giữ kết nối suốt lúc nhúng — chỗ phải chờ dịch vụ mô hình lâu (hỏi trợ lý) thì gọi riêng
        `embed_question` rồi mới lấy kết nối cho `find`.

        Raises:
            LlmTemporaryError: dịch vụ nhúng tạm không phục vụ được.
            LlmPermanentError: dịch vụ nhúng từ chối yêu cầu.
        """
        return self.find(connection, profile, self.embed_question(question, embedder))

    def embed_question(
        self, question: str, embedder: EmbeddingProvider | None = None, deadline: float | None = None
    ) -> EmbeddedQuestion:
        """Nhúng câu hỏi — chỉ gọi dịch vụ mô hình, không cần CSDL; `embedder` bỏ trống thì dùng khoá nền tảng;
        `deadline` là mốc `time.monotonic()` phải nhúng xong trước.

        Raises:
            LlmTemporaryError: dịch vụ nhúng tạm không phục vụ được.
            LlmPermanentError: dịch vụ nhúng từ chối yêu cầu.
        """
        embedded = (embedder or self._embedder).embed_query(question, deadline=deadline)
        return EmbeddedQuestion(text=question, vector=embedded.vectors[0], tokens=embedded.input_tokens)

    def find(self, connection: TenantConnection, profile: AccessProfile, question: EmbeddedQuestion) -> RetrievalResult:
        """Đoạn có căn cứ cho câu hỏi đã nhúng, trong phạm vi đọc của người hỏi — chỉ đọc CSDL."""
        settings = self._settings
        query = VectorQuery(
            vector=question.vector,
            index_version=self.index_version,
            text=question.text,
            limit=settings.top_k,
            candidates=settings.candidates,
            hybrid=settings.hybrid,
        )
        found = search(connection, reader_scope(profile), query)
        best = max((chunk.similarity for chunk in found), default=None)
        is_grounded = best is not None and best >= settings.min_similarity
        return RetrievalResult(
            chunks=found if is_grounded else [],
            best_similarity=best,
            threshold=settings.min_similarity,
            query_tokens=question.tokens,
        )

    def nearest_per_document(
        self, connection: TenantConnection, profile: AccessProfile, vector: list[float], max_documents: int
    ) -> list[AuthorizedChunk]:
        """Mỗi tài liệu một đoạn gần véc-tơ nhất, tối đa `max_documents` tài liệu, chỉ đoạn đạt ngưỡng có căn cứ và
        trong phạm vi đọc của người gọi — cho khối tài liệu liên quan, véc-tơ có thể lấy từ bộ đệm."""
        query = VectorQuery(
            vector=vector,
            index_version=self.index_version,
            text="",
            limit=self._settings.candidates,
            candidates=self._settings.candidates,
        )
        best_by_document: dict[int, AuthorizedChunk] = {}
        for chunk in search(connection, reader_scope(profile), query):
            if chunk.similarity < self._settings.min_similarity:
                break  # kết quả đã sắp giảm dần theo độ giống
            best_by_document.setdefault(chunk.document_id, chunk)
            if len(best_by_document) == max_documents:
                break
        return list(best_by_document.values())
