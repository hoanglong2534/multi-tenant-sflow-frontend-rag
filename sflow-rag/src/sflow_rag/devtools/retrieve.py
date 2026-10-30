"""Điểm cuối thử nghiệm `GET /dev/retrieve?q=`: các đoạn trợ lý sẽ dùng để trả lời một câu hỏi, kèm điểm, theo đúng
phạm vi đọc của người gọi.

Dùng để thấy tận mắt lọc quyền ở tầng truy xuất: cùng câu hỏi, người Phòng Nhân sự thấy đoạn của tài liệu chỉ dành
cho Khối Văn phòng, người Phòng Kế hoạch thì không. Chỉ gắn khi chạy ở môi trường dev.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pydantic import Field

from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.common.envelope import CamelModel, ok
from sflow_rag.common.errors import AppError
from sflow_rag.deps import ContextDep, TenantConnectionDep, require_permission
from sflow_rag.llm.embedding import LlmPermanentError, LlmTemporaryError

router = APIRouter(prefix="/dev", tags=["Thử nghiệm (chỉ dev)"])

QUESTION_MAX_LENGTH = 2000
"""Độ dài tối đa câu hỏi, như ô hỏi trợ lý."""

ReaderDep = Annotated[AccessProfile, Depends(require_permission("KNOWLEDGE_QUERY", "KNOWLEDGE_MANAGE"))]


class RetrievedChunk(CamelModel):
    """Một đoạn truy xuất được."""

    chunk_id: int = Field(description="Khoá đoạn")
    document_id: int = Field(description="Khoá tài liệu")
    document_name: str = Field(description="Tên tài liệu")
    file_generation: int = Field(description="Thế hệ tệp đang phục vụ")
    file_type: str = Field(description="Loại tệp")
    seq: int = Field(description="Số thứ tự đoạn trong tệp")
    section_path: str | None = Field(description="Vị trí trong tài liệu")
    page_from: int | None = Field(description="Trang đầu")
    page_to: int | None = Field(description="Trang cuối")
    similarity: float = Field(description="Độ giống cô-sin với câu hỏi")
    score: float = Field(description="Điểm xếp hạng")
    content: str = Field(description="Nội dung đoạn")


class RetrievalPreview(CamelModel):
    """Kết quả truy xuất một câu hỏi."""

    question: str = Field(description="Câu hỏi")
    grounded: bool = Field(description="Có đoạn đạt ngưỡng có căn cứ — sai thì trợ lý trả câu từ chối")
    threshold: float = Field(description="Ngưỡng có căn cứ đang áp")
    best_similarity: float | None = Field(description="Độ giống của đoạn gần nhất trong phạm vi đọc, kể cả dưới ngưỡng")
    chunks: list[RetrievedChunk] = Field(description="Đoạn đưa cho mô hình, gần nhất trước; rỗng khi không có căn cứ")


@router.get("/retrieve", summary="Đoạn trợ lý sẽ dùng cho một câu hỏi")
def retrieve(
    profile: ReaderDep,
    connection: TenantConnectionDep,
    context: ContextDep,
    q: Annotated[str, Query(min_length=1, max_length=QUESTION_MAX_LENGTH, description="Câu hỏi")],
) -> dict[str, Any]:
    """Truy xuất theo phạm vi đọc của người gọi; không gọi mô hình trả lời, không tính lượt hỏi."""
    try:
        result = context.retriever.retrieve(connection, profile, q)
    except (LlmTemporaryError, LlmPermanentError) as error:
        raise AppError(503, "MSG-57") from error
    chunks = [
        RetrievedChunk(
            chunk_id=chunk.chunk_id,
            document_id=chunk.document_id,
            document_name=chunk.document_name,
            file_generation=chunk.file_generation,
            file_type=chunk.file_type,
            seq=chunk.seq,
            section_path=chunk.section_path,
            page_from=chunk.page_from,
            page_to=chunk.page_to,
            similarity=round(chunk.similarity, 4),
            score=round(chunk.score, 4),
            content=chunk.content,
        )
        for chunk in result.chunks
    ]
    best = None if result.best_similarity is None else round(result.best_similarity, 4)
    preview = RetrievalPreview(
        question=q, grounded=result.grounded, threshold=result.threshold, best_similarity=best, chunks=chunks
    )
    return ok(preview.model_dump(mode="json"))
