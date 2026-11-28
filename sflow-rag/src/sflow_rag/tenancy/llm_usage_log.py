"""Ghi nhật ký mức dùng mô hình (`llm_usage_logs`) trong CSDL của doanh nghiệp — một dòng cho mỗi lượt gọi dịch vụ
mô hình: nhúng câu hỏi, trả lời, nhúng tài liệu, thử khoá. Một chỗ ghi cho cả hỏi đáp, đánh chỉ mục và trang khoá.
"""

import time
from dataclasses import dataclass

from sflow_rag.tenancy.pools import TenantConnection


@dataclass(frozen=True)
class UsageLog:
    """Một lượt gọi dịch vụ mô hình cần ghi nhật ký."""

    operation: str
    """`QUERY_EMBEDDING`, `CHAT_ANSWER`, `DOCUMENT_EMBEDDING` hoặc `KEY_TEST`."""
    model: str
    """Tên mô hình đã gọi."""
    key_source: str
    """`PLATFORM_KEY` hoặc `TENANT_KEY`."""
    latency_ms: int
    """Thời gian gọi, mili giây."""
    result: str
    """`SUCCESS`, `FAILED`, `RATE_LIMITED` hoặc `TIMEOUT`."""
    user_id: int | None = None
    """Người gây ra lượt gọi; `None` với lượt do hệ thống tự chạy (đánh chỉ mục)."""
    chat_message_id: int | None = None
    """Câu hỏi mà lượt gọi phục vụ; `None` khi không thuộc câu hỏi nào."""
    file_id: int | None = None
    """Tệp tri thức đang được nhúng; `None` khi không phải lượt nhúng tài liệu."""
    input_tokens: int = 0
    """Token gửi vào mô hình."""
    output_tokens: int = 0
    """Token mô hình trả ra."""


def record_usage(connection: TenantConnection, log: UsageLog) -> None:
    """Ghi một dòng nhật ký mức dùng mô hình."""
    connection.execute(
        """
        INSERT INTO llm_usage_logs (operation, model, key_source, user_id, chat_message_id, file_id, input_tokens,
                                    output_tokens, latency_ms, result)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (
            log.operation,
            log.model,
            log.key_source,
            log.user_id,
            log.chat_message_id,
            log.file_id,
            log.input_tokens,
            log.output_tokens,
            log.latency_ms,
            log.result,
        ),
    )


def elapsed_ms(started: float) -> int:
    """Số mili giây từ mốc `time.monotonic()` lúc bắt đầu gọi tới bây giờ."""
    return int((time.monotonic() - started) * 1000)
