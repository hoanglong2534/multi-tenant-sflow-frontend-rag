"""Dựng bản chụp nguồn trích dẫn và đổi bản ghi tin nhắn sang dạng trả cho giao diện — hàm thuần."""

import re

from sflow_rag.chat.repository import MessageRecord
from sflow_rag.chat.schemas import AnswerKind, ChatMessage, ChatSource, MessageRating, SenderType, TicketRef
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


def build_sources(chunks: list[AuthorizedChunk], answer_text: str) -> list[ChatSource]:
    """Bản chụp các đoạn được trích, đánh số 1, 2, … theo thứ tự truyền vào (đúng số `[n]` đã đánh lại)."""
    answer_words = _words(answer_text)
    return [
        ChatSource(
            index=index,
            document_id=chunk.document_id,
            doc_name=chunk.document_name,
            file_type=chunk.file_type,
            file_generation=chunk.file_generation,
            chunk_seq=chunk.seq,
            position=chunk.section_path,
            page=chunk.page_from,
            excerpt=chunk.content[:EXCERPT_MAX_CHARS],
            highlight=_highlight(chunk.content[:EXCERPT_MAX_CHARS], answer_words),
        )
        for index, chunk in enumerate(chunks, start=1)
    ]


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


def _highlight(excerpt: str, answer_words: set[str]) -> str | None:
    """Câu của đoạn trích chung nhiều từ nhất với câu trả lời; không câu nào đủ từ chung thì không tô."""
    best: tuple[int, str] | None = None
    for sentence in SENTENCE_SPLIT.split(excerpt):
        shared = len(_words(sentence) & answer_words)
        if sentence.strip() and (best is None or shared > best[0]):
            best = (shared, sentence.strip())
    if best is None or best[0] < HIGHLIGHT_MIN_SHARED_WORDS:
        return None
    return best[1]
