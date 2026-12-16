"""Mô hình thân yêu cầu và phản hồi của trang khoá mô hình ngôn ngữ và trang mức dùng trợ lý — tên trường khớp kiểu dữ
liệu của giao diện (`features/assistant/types/aiConfig.ts`)."""

from datetime import datetime

from pydantic import Field

from sflow_rag.common.envelope import CamelModel
from sflow_rag.llm.keys import KeySource

KEY_MIN_CHARS = 20
"""Khoá ngắn nhất."""

KEY_MAX_CHARS = 340
"""Khoá dài nhất. Chọn để bản mã hoá (nonce 12 + khoá + thẻ 16 byte, base64) vừa cột lưu 500 ký tự: 340 ký tự → 492."""


class AiKeyConfig(CamelModel):
    """Trạng thái khoá đang dùng. Chỉ có bản che của khoá — không đường nào trả giá trị đầy đủ."""

    mode: KeySource = Field(description="Nguồn khoá đang dùng")
    masked_key: str | None = Field(
        description="Khoá riêng dạng che (4 ký tự đầu, 4 ký tự cuối); `null` với khoá nền tảng"
    )
    updated_at: datetime | None = Field(description="Lúc lưu khoá riêng; `null` với khoá nền tảng")


class AiKeyInput(CamelModel):
    """Khoá riêng gửi lên để lưu."""

    api_key: str = Field(
        description=f"Khoá của dịch vụ mô hình ngôn ngữ, {KEY_MIN_CHARS}–{KEY_MAX_CHARS} ký tự, không khoảng trắng"
    )


class AiKeyTestInput(CamelModel):
    """Khoá gửi lên để thử; bỏ trống thì thử khoá đang lưu."""

    api_key: str | None = Field(default=None, description="Khoá cần thử — không được lưu; trống = khoá đang lưu")


class AiKeyTestResult(CamelModel):
    """Kết quả gửi thử một yêu cầu tới dịch vụ bằng khoá — không bao giờ kèm thông điệp lỗi thô của dịch vụ."""

    valid: bool = Field(description="`true` khi dịch vụ nhận khoá")
    latency_ms: int | None = Field(
        description="Thời gian phản hồi, mili giây; `null` khi khoá không hợp lệ hoặc khoá đã hết hạn mức"
    )
    quota_exhausted: bool = Field(
        default=False,
        description="`true` khi khoá đúng nhưng đã hết hạn mức của nhà cung cấp — câu hỏi lỗi tới khi hạn mức mở lại",
    )
    retry_at: datetime | None = Field(
        default=None, description="Mốc nhà cung cấp hẹn gọi lại khi khoá hết hạn mức; `null` khi không hẹn"
    )


class DailyCalls(CamelModel):
    """Số lượt hỏi trợ lý của một ngày."""

    date: str = Field(description="Ngày, dạng `yyyy-MM-dd` giờ Việt Nam")
    calls: int = Field(description="Số lượt hỏi có gọi mô hình trả lời")


class AiUsage(CamelModel):
    """Số liệu trang mức dùng trợ lý của một tháng."""

    month: str = Field(description="Tháng đang xem, dạng `yyyy-MM`")
    months: list[str] = Field(description="Các tháng có số liệu, mới nhất trước")
    has_data: bool = Field(description="`false` khi tháng chưa có số liệu")
    key_mode: KeySource = Field(description="Nguồn khoá đang dùng")
    package_name: str = Field(description="Tên gói dịch vụ")
    ai_call_used: int = Field(description="Số lượt hỏi đã tính vào hạn mức trong tháng")
    ai_call_limit: int | None = Field(description="Hạn mức lượt hỏi của gói; `null` = không giới hạn")
    reset_date: str = Field(description="Ngày bộ đếm lượt hỏi đặt lại, `yyyy-MM-dd` — ngày đầu tháng kế tiếp")
    chunk_used: int = Field(description="Số đoạn tri thức")
    chunk_limit: int | None = Field(description="Trần số đoạn của gói; `null` = không giới hạn")
    document_total: int = Field(description="Tổng số tài liệu")
    document_indexed: int = Field(description="Số tài liệu dùng được")
    document_processing: int = Field(description="Số tài liệu chờ hoặc đang xử lý")
    document_failed: int = Field(description="Số tài liệu lỗi")
    knowledge_storage_mb: float = Field(description="Dung lượng tài liệu tri thức, MB")
    storage_limit_gb: int | None = Field(description="Hạn mức dung lượng của gói, GB; `null` = không giới hạn")
    token_total: int = Field(description="Tổng số token vào và ra trong tháng — chỉ theo dõi, không chặn")
    token_average_per_call: int = Field(description="Số token trung bình mỗi lượt hỏi")
    daily: list[DailyCalls] = Field(description="Số lượt hỏi từng ngày của tháng")
    platform_daily_limit_reached: bool = Field(description="`true` khi nền tảng đã hết lượt dùng chung của hôm nay")
    platform_reset_at: datetime | None = Field(description="Giờ bộ đếm chung đặt lại; `null` khi chưa hết lượt chung")
