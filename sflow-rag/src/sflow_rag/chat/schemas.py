"""Mô hình dữ liệu của hỏi đáp: thân yêu cầu và phản hồi của các điểm cuối phiên, tin nhắn, đánh giá, kiểm lại nguồn.
Tên trường JSON khớp kiểu dữ liệu của giao diện (`features/assistant/types/chat.ts`, `lib/knowledge/sourceTypes.ts`)."""

from datetime import datetime
from enum import StrEnum
from typing import Annotated

from pydantic import Field, StringConstraints

from sflow_rag.common.envelope import CamelModel
from sflow_rag.llm.keys import KeySource


class SenderType(StrEnum):
    """Người gửi một tin nhắn."""

    USER = "USER"
    ASSISTANT = "ASSISTANT"


class AnswerKind(StrEnum):
    """Loại câu trả lời — quyết cách giao diện hiện."""

    SOURCED = "SOURCED"
    """Trả lời từ tài liệu, có nguồn."""
    TICKET_LOOKUP = "TICKET_LOOKUP"
    """Tra cứu đơn."""
    REFUSED = "REFUSED"
    """Từ chối — không có căn cứ, hoặc yêu cầu ngoài khả năng."""
    GREETING = "GREETING"
    """Lời chào cố định, không tính lượt."""


class MessageRating(StrEnum):
    """Đánh giá một câu trả lời."""

    HELPFUL = "HELPFUL"
    NOT_HELPFUL = "NOT_HELPFUL"


KeyMode = KeySource
"""Nguồn khoá mô hình đang dùng: `PLATFORM_KEY` hoặc `TENANT_KEY`."""


SessionTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
"""Tiêu đề phiên: bỏ khoảng trắng hai đầu, 1–255 ký tự."""


class ChatSessionRow(CamelModel):
    """Một phiên hỏi đáp của người đang đăng nhập."""

    id: int = Field(description="Khoá phiên")
    title: str | None = Field(description="Tiêu đề — sinh từ câu hỏi đầu, sửa được; `null` khi chưa có câu hỏi")
    created_at: datetime = Field(description="Lúc mở phiên")
    updated_at: datetime = Field(description="Lần cập nhật cuối")
    first_question: str | None = Field(description="Câu hỏi đầu tiên")
    question_count: int = Field(description="Số câu hỏi trong phiên")
    not_helpful_count: int = Field(description="Số câu trả lời bị đánh giá không hữu ích")


class KnowledgeExcerpt(CamelModel):
    """Một đoạn tài liệu được trích: đủ để hiện tên tài liệu, vị trí và đoạn trích mà không phải mở tài liệu."""

    document_id: int = Field(description="Khoá tài liệu")
    doc_name: str = Field(description="Tên tài liệu lúc trích")
    file_type: str = Field(description="Loại tệp")
    file_generation: int = Field(description="Thế hệ tệp lúc trích — mở lại tệp gốc thì so số này")
    chunk_seq: int = Field(description="Số thứ tự đoạn trong tệp, đếm từ 1")
    position: str | None = Field(description="Vị trí trong tài liệu, ví dụ `Chương II › Điều 5`")
    page: int | None = Field(description="Trang chứa đoạn — chỉ với PDF")
    excerpt: str = Field(description="Nội dung đoạn, tối đa 1.500 ký tự")
    highlight: str | None = Field(description="Câu của đoạn liên quan nhất, để tô sáng; `null` khi không tô")


class ChatSource(KnowledgeExcerpt):
    """Một nguồn của câu trả lời — bản chụp lúc trả lời, không đổi khi tài liệu được thay sau đó."""

    index: int = Field(description="Số thứ tự nguồn, khớp dấu `[n]`, đếm từ 1")


class TicketRef(CamelModel):
    """Một mã đơn nhắc tới trong câu trả lời tra cứu đơn."""

    ticket_code: str = Field(description="Mã đơn")
    ticket_id: int = Field(description="Khoá đơn")


class ChatMessage(CamelModel):
    """Một tin nhắn: câu hỏi của người dùng hoặc câu trả lời của trợ lý."""

    id: int = Field(description="Khoá tin nhắn")
    sender_type: SenderType = Field(description="Người gửi")
    content: str = Field(description="Nội dung; câu trả lời có dấu `[n]` trỏ tới nguồn thứ n")
    sources: list[ChatSource] = Field(description="Nguồn trích dẫn — chỉ câu trả lời dựa trên tài liệu mới có")
    function_called: str | None = Field(description="Hàm tra cứu đơn đã dùng; `null` khi không tra cứu đơn")
    rating: MessageRating | None = Field(description="Đánh giá của người hỏi")
    answer_kind: AnswerKind | None = Field(description="Loại câu trả lời; `null` với câu hỏi")
    message_code: str | None = Field(
        description="`MSG-123` (từ chối không có căn cứ) hoặc `MSG-124` (lời chào) — giao diện hiện đúng ngôn ngữ"
    )
    ticket_refs: list[TicketRef] = Field(description="Mã đơn trong câu trả lời kèm khoá đơn")
    reply_to_message_id: int | None = Field(description="Câu hỏi mà câu trả lời này đáp; `null` với câu hỏi")
    created_at: datetime = Field(description="Lúc gửi")


class ChatQuota(CamelModel):
    """Hạn mức lượt hỏi và tình trạng kho tri thức hiện ở đầu trang hỏi đáp."""

    key_mode: KeyMode = Field(description="Nguồn khoá đang dùng — khoá riêng thì không tính lượt vào hạn mức gói")
    package_name: str = Field(description="Tên gói dịch vụ")
    used: int = Field(description="Số lượt hỏi đã dùng trong tháng")
    limit: int | None = Field(description="Hạn mức lượt hỏi mỗi tháng; `null` = không giới hạn")
    reset_date: str = Field(description="Ngày đặt lại bộ đếm, `yyyy-MM-dd`")
    daily_limit_reached: bool = Field(description="Nền tảng đã hết lượt dùng chung của hôm nay")
    daily_reset_at: datetime | None = Field(description="Mốc mở lại khi hết lượt chung; `null` khi không chặn")
    processing_documents: int = Field(description="Số tài liệu đang chờ hoặc đang xử lý — chưa tham gia câu trả lời")
    usable_documents: int = Field(description="Số tài liệu đã dùng được")


class AskInput(CamelModel):
    """Thân câu hỏi gửi trợ lý. Độ dài câu hỏi kiểm ở tầng nghiệp vụ để báo đúng câu "cần từ 3 đến 2.000 ký tự"."""

    question: str = Field(description="Câu hỏi, 3–2.000 ký tự")
    retry_of_message_id: int | None = Field(
        default=None, description="Câu hỏi chưa có câu trả lời cần hỏi lại — bỏ câu cũ, ghi lại ở cuối phiên"
    )


class AskResult(CamelModel):
    """Câu hỏi đã ghi và câu trả lời."""

    question: ChatMessage = Field(description="Câu hỏi đã ghi vào phiên")
    answer: ChatMessage = Field(description="Câu trả lời đã hậu kiểm trích dẫn")


class RatingInput(CamelModel):
    """Thân đánh giá câu trả lời."""

    rating: MessageRating | None = Field(default=None, description="`HELPFUL`, `NOT_HELPFUL`, hoặc `null` để bỏ")


class RenameInput(CamelModel):
    """Thân đổi tên phiên."""

    title: SessionTitle = Field(description="Tiêu đề mới, 1–255 ký tự")


class SourceAvailability(CamelModel):
    """Tình trạng hiện tại của tài liệu nguồn, kiểm lại mỗi lần mở popup nguồn."""

    available: bool = Field(description="`false` khi tài liệu đã xoá, đã thay bản khác, chưa dùng được, hoặc hết quyền")
    scope_type: str | None = Field(description="Loại phạm vi được đọc; `null` khi không còn mở được")
    scope_name: str | None = Field(description="Tên đơn vị hoặc vai trò được đọc; `null` với toàn doanh nghiệp")
    file_name: str | None = Field(description="Tên tệp gốc; `null` khi không còn mở được")
