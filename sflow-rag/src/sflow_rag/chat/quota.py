"""Hạn mức lượt hỏi: giữ chỗ và hoàn lượt tháng ở platform-service, trần ngày toàn nền tảng, và số liệu hạn mức hiện ở
đầu trang hỏi đáp.

Doanh nghiệp dùng khoá riêng thì không giữ chỗ, không đếm trần ngày — lượt gọi không tốn hạn mức của nền tảng.
"""

import logging
from dataclasses import dataclass

from sflow_rag.chat import repository
from sflow_rag.chat.schemas import ChatQuota
from sflow_rag.clients.schemas import TenantRuntime
from sflow_rag.common.clock import first_day_of_next_month, today_in_vietnam
from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language
from sflow_rag.context import AppContext
from sflow_rag.llm.daily_cap import CALLS_PER_QUESTION
from sflow_rag.llm.keys import KeySource
from sflow_rag.security.reader_scope import ReaderScope
from sflow_rag.tenancy.pools import TenantConnection

logger = logging.getLogger(__name__)

TOO_MANY_REQUESTS = 429
"""Mã HTTP khi hết lượt."""


@dataclass
class Reservation:
    """Một lượt đã giữ chỗ trong hạn mức tháng — cần hoàn khi không gọi được mô hình trả lời — kèm số lượt gọi đã giữ
    chỗ trong trần ngày của nền tảng."""

    month: str
    """Tháng đã giữ chỗ, `yyyy-MM`."""
    unused_daily_calls: int = CALLS_PER_QUESTION
    """Số lượt gọi đã giữ chỗ trong trần ngày mà chưa dùng tới — mỗi lượt gọi mô hình trừ một, hết thì mới đếm thêm."""


def reserve(context: AppContext, tenant: TenantRuntime, mode: KeySource, language: Language) -> Reservation | None:
    """Giữ chỗ một lượt hỏi khi dùng khoá nền tảng; khoá riêng thì không giữ (`None`).

    Raises:
        AppError: 429 khi nền tảng hết lượt dùng chung của hôm nay (lượt tháng không bị trừ), hoặc doanh nghiệp đã
            hết lượt hỏi trong tháng.
    """
    if mode is KeySource.TENANT_KEY:
        return None
    if not context.daily_cap.try_reserve(CALLS_PER_QUESTION):
        raise daily_limit_error(context, language)
    try:
        reservation = context.platform.reserve_ai_call(tenant.tenant_code)
    except Exception:
        context.daily_cap.give_back(CALLS_PER_QUESTION)
        raise
    context.usage.forget(tenant.tenant_code)
    if not reservation.granted:
        context.daily_cap.give_back(CALLS_PER_QUESTION)
        params: dict[str, object] = {"ten_goi": tenant.package.package_name, "han_muc": reservation.limit}
        raise AppError(TOO_MANY_REQUESTS, "MSG-44", params)
    return Reservation(month=reservation.month)


def count_daily_call(context: AppContext, reservation: Reservation | None) -> None:
    """Đếm một lượt gọi bằng khoá nền tảng vào trần ngày: trừ vào phần đã giữ chỗ, hết phần đó mới đếm thêm."""
    if reservation is not None and reservation.unused_daily_calls > 0:
        reservation.unused_daily_calls -= 1
        return
    context.daily_cap.count_call()


def return_unused_daily_calls(context: AppContext, reservation: Reservation | None) -> None:
    """Trả lại trần ngày các lượt gọi đã giữ chỗ mà câu hỏi không dùng tới (từ chối sớm, lỗi trước khi gọi)."""
    if reservation is None:
        return
    context.daily_cap.give_back(reservation.unused_daily_calls)
    reservation.unused_daily_calls = 0


def release(context: AppContext, tenant: TenantRuntime, reservation: Reservation | None) -> None:
    """Hoàn lượt đã giữ chỗ. Hoàn lỗi thì chỉ ghi nhật ký — không che lỗi gốc của câu hỏi."""
    if reservation is None:
        return
    try:
        context.platform.release_ai_call(tenant.tenant_code, reservation.month)
    except Exception:
        logger.exception("Không hoàn được lượt hỏi tháng %s của %s", reservation.month, tenant.tenant_code)
    context.usage.forget(tenant.tenant_code)


def daily_limit_error(context: AppContext, language: Language) -> AppError:
    """429 "hết lượt dùng chung của hôm nay", kèm giờ mở lại theo giờ Việt Nam."""
    reset_at = context.daily_cap.reset_at()
    reset_text = reset_at.strftime("%H:%M %d/%m/%Y") if language is Language.VI else reset_at.strftime("%H:%M %Y-%m-%d")
    return AppError(TOO_MANY_REQUESTS, "MSG-122", {"gio_dat_lai": reset_text})


def service_daily_limit_error(
    context: AppContext, mode: KeySource, error: Exception, language: Language
) -> AppError | None:
    """Dịch vụ mô hình báo khoá nền tảng đã hết hạn mức ngày: chặn câu hỏi mới tới mốc dịch vụ hẹn và trả lỗi 429
    "hết lượt dùng chung của hôm nay" kèm mốc đó. Khoá riêng của doanh nghiệp hay lỗi khác thì `None`."""
    if mode is not KeySource.PLATFORM_KEY or not context.daily_cap.block_on_daily_quota(error):
        return None
    return daily_limit_error(context, language)


def build_quota(
    context: AppContext, tenant: TenantRuntime, connection: TenantConnection, scope: ReaderScope
) -> ChatQuota:
    """Số liệu đầu trang hỏi đáp: nguồn khoá, lượt đã dùng / hạn mức, ngày đặt lại, trần ngày, tài liệu theo trạng
    thái — chỉ đếm tài liệu trong phạm vi đọc của người hỏi."""
    mode = context.models.key_source(tenant.tenant_code)
    usage = context.usage.current(tenant.tenant_code)
    processing, usable = repository.document_counts(connection, scope)
    daily_reached = mode is KeySource.PLATFORM_KEY and context.daily_cap.question_blocked()
    return ChatQuota(
        key_mode=mode,
        package_name=tenant.package.package_name,
        used=usage.ai_call_count,
        limit=tenant.package.max_ai_calls_per_month,
        reset_date=first_day_of_next_month(today_in_vietnam()).isoformat(),
        daily_limit_reached=daily_reached,
        daily_reset_at=context.daily_cap.reset_at() if daily_reached else None,
        processing_documents=processing,
        usable_documents=usable,
    )
