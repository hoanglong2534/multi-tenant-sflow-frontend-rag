"""Dựng đoạn trích, bản chụp nguồn trích dẫn và đổi bản ghi tin nhắn sang dạng trả cho giao diện — hàm thuần."""

import re

from sflow_rag.chat.repository import MessageRecord
from sflow_rag.chat.schemas import (
    AnswerKind,
    ChatMessage,
    ChatSource,
    KnowledgeExcerpt,
    MessageRating,
    SenderType,
    TicketRef,
)
from sflow_rag.ingestion.text_tools import strip_accents
from sflow_rag.vectorstore.authorized import AuthorizedChunk

EXCERPT_MAX_CHARS = 1500
"""Đoạn trích lưu kèm nguồn dài tối đa chừng này ký tự."""

HIGHLIGHT_MIN_SHARED_WORDS = 3
"""Câu của đoạn phải chung ít nhất chừng này từ với câu trả lời mới được tô sáng."""

SENTENCE_SPLIT = re.compile(r"(?<=[.!?;])\s+|\n+")
"""Chỗ tách câu trong đoạn trích."""

WORD = re.compile(r"\w+")
"""Một từ."""


def build_excerpt(chunk: AuthorizedChunk, reference_text: str, min_shared_words: int) -> KnowledgeExcerpt:
    """Đoạn trích của một đoạn đã kiểm quyền; tô câu chung nhiều từ nhất với `reference_text` khi chung ít nhất
    `min_shared_words` từ."""
    excerpt = chunk.content[:EXCERPT_MAX_CHARS]
    return KnowledgeExcerpt(
        document_id=chunk.document_id,
        doc_name=chunk.document_name,
        file_type=chunk.file_type,
        file_generation=chunk.file_generation,
        chunk_seq=chunk.seq,
        position=chunk.section_path,
        page=chunk.page_from,
        excerpt=excerpt,
        highlight=_highlight(excerpt, _words(reference_text), min_shared_words),
    )


def build_sources(chunks: list[AuthorizedChunk], answer_text: str) -> list[ChatSource]:
    """Bản chụp các đoạn được trích, đánh số 1, 2, … theo thứ tự truyền vào (đúng số `[n]` đã đánh lại)."""
    sources: list[ChatSource] = []
    for index, chunk in enumerate(chunks, start=1):
        excerpt = build_excerpt(chunk, answer_text, HIGHLIGHT_MIN_SHARED_WORDS)
        sources.append(ChatSource(index=index, **excerpt.model_dump(by_alias=False)))
    return sources


def to_message(record: MessageRecord) -> ChatMessage:
    """Tin nhắn dạng trả về từ bản ghi."""
    return ChatMessage(
        id=record.id,
        sender_type=SenderType(record.sender_type),
        content=record.content,
        sources=[ChatSource.model_validate(source) for source in record.sources or []],
        function_called=record.function_called,
        rating=None if record.rating is None else MessageRating(record.rating),
        answer_kind=None if record.answer_kind is None else AnswerKind(record.answer_kind),
        message_code=record.message_code,
        ticket_refs=[TicketRef.model_validate(ref) for ref in record.ticket_refs or []],
        reply_to_message_id=record.reply_to_message_id,
        created_at=record.created_at,
    )


def _words(text: str) -> set[str]:
    return set(WORD.findall(strip_accents(text)))


def _highlight(excerpt: str, reference_words: set[str], min_shared_words: int) -> str | None:
    """Câu của đoạn trích chung nhiều từ nhất với chữ đối chiếu; không câu nào đủ từ chung thì không tô."""
    best: tuple[int, str] | None = None
    for sentence in SENTENCE_SPLIT.split(excerpt):
        shared = len(_words(sentence) & reference_words)
        if sentence.strip() and (best is None or shared > best[0]):
            best = (shared, sentence.strip())
    if best is None or best[0] < min_shared_words:
        return None
    return best[1]
