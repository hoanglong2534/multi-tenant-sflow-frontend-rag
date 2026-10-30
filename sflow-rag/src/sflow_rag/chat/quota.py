"""Hạn mức lượt hỏi: nguồn khoá doanh nghiệp đang dùng, giữ chỗ và hoàn lượt tháng ở platform-service, trần ngày toàn
nền tảng, và số liệu hạn mức hiện ở đầu trang hỏi đáp.

Doanh nghiệp dùng khoá riêng thì không giữ chỗ, không đếm trần ngày — lượt gọi không tốn hạn mức của nền tảng.
"""

import logging
from dataclasses import dataclass
from datetime import date

from sflow_rag.chat import repository
from sflow_rag.chat.schemas import ChatQuota, KeyMode
from sflow_rag.clients.schemas import TenantRuntime
from sflow_rag.common.clock import today_in_vietnam
from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language
from sflow_rag.context import AppContext
from sflow_rag.tenancy.pools import TenantConnection

logger = logging.getLogger(__name__)

CALLS_PER_QUESTION = 2
"""Một câu hỏi tốn hai lượt gọi dịch vụ: nhúng câu hỏi và trả lời."""

TOO_MANY_REQUESTS = 429
"""Mã HTTP khi hết lượt."""

DECEMBER = 12
"""Tháng cuối năm — tháng sau là tháng 1 năm sau."""


@dataclass(frozen=True)
class Reservation:
    """Một lượt đã giữ chỗ trong hạn mức tháng — cần hoàn khi không gọi được mô hình trả lời."""

    month: str
    """Tháng đã giữ chỗ, `yyyy-MM`."""


def key_mode(context: AppContext, tenant: TenantRuntime) -> KeyMode:
    """Doanh nghiệp đang dùng khoá riêng hay khoá của nền tảng."""
    config = context.org.get_llm_key(tenant.tenant_code)
    return KeyMode.TENANT_KEY if config.encrypted_key is not None else KeyMode.PLATFORM_KEY


def reserve(context: AppContext, tenant: TenantRuntime, mode: KeyMode, language: Language) -> Reservation | None:
    """Giữ chỗ một lượt hỏi khi dùng khoá nền tảng; khoá riêng thì không giữ (`None`).

    Raises:
        AppError: 429 khi nền tảng hết lượt dùng chung của hôm nay (lượt tháng không bị trừ), hoặc doanh nghiệp đã
            hết lượt hỏi trong tháng.
    """
    if mode is KeyMode.TENANT_KEY:
        return None
    if not context.daily_cap.has_room(CALLS_PER_QUESTION):
        raise daily_limit_error(context, language)
    reservation = context.platform.reserve_ai_call(tenant.tenant_code)
    if not reservation.granted:
        params: dict[str, object] = {"ten_goi": tenant.package.package_name, "han_muc": reservation.limit}
        raise AppError(TOO_MANY_REQUESTS, "MSG-44", params)
    return Reservation(month=reservation.month)


def release(context: AppContext, tenant: TenantRuntime, reservation: Reservation | None) -> None:
    """Hoàn lượt đã giữ chỗ. Hoàn lỗi thì chỉ ghi nhật ký — không che lỗi gốc của câu hỏi."""
    if reservation is None:
        return
    try:
        context.platform.release_ai_call(tenant.tenant_code, reservation.month)
    except Exception:
        logger.exception("Không hoàn được lượt hỏi tháng %s của %s", reservation.month, tenant.tenant_code)


def daily_limit_error(context: AppContext, language: Language) -> AppError:
    """429 "hết lượt dùng chung của hôm nay", kèm giờ mở lại theo giờ Việt Nam."""
    reset_at = context.daily_cap.reset_at()
    reset_text = reset_at.strftime("%H:%M %d/%m/%Y") if language is Language.VI else reset_at.strftime("%H:%M %Y-%m-%d")
    return AppError(TOO_MANY_REQUESTS, "MSG-122", {"gio_dat_lai": reset_text})


def build_quota(context: AppContext, tenant: TenantRuntime, connection: TenantConnection) -> ChatQuota:
    """Số liệu đầu trang hỏi đáp: nguồn khoá, lượt đã dùng / hạn mức, ngày đặt lại, trần ngày, tài liệu theo trạng
    thái."""
    mode = key_mode(context, tenant)
    usage = context.platform.get_usage(tenant.tenant_code)
    processing, usable = repository.document_counts(connection)
    daily_reached = mode is KeyMode.PLATFORM_KEY and not context.daily_cap.has_room(CALLS_PER_QUESTION)
    return ChatQuota(
        key_mode=mode,
        package_name=tenant.package.package_name,
        used=usage.ai_call_count,
        limit=tenant.package.max_ai_calls_per_month,
        reset_date=_first_day_of_next_month(today_in_vietnam()).isoformat(),
        daily_limit_reached=daily_reached,
        daily_reset_at=context.daily_cap.reset_at() if daily_reached else None,
        processing_documents=processing,
        usable_documents=usable,
    )


def _first_day_of_next_month(today: date) -> date:
    if today.month == DECEMBER:
        return date(today.year + 1, 1, 1)
    return date(today.year, today.month + 1, 1)
