"""Số liệu trang mức dùng trợ lý của một tháng: lượt hỏi và hạn mức (platform-service), số đoạn, tài liệu theo trạng
thái, dung lượng (bảng của rag-service), token và lượt hỏi từng ngày (nhật ký mức dùng mô hình), trần ngày của nền
tảng.

Lượt hỏi đã tính vào hạn mức là bộ đếm của platform-service; lượt hỏi từng ngày và token đếm từ nhật ký mức dùng nên
gồm cả lượt bằng khoá riêng (khác tài liệu API: một nguồn cho cả hai — EP-11-21).
"""

import re
from datetime import date, timedelta

from sflow_rag.clients.schemas import TenantRuntime
from sflow_rag.common.clock import first_day_of_next_month, today_in_vietnam
from sflow_rag.common.errors import FieldProblem, bad_request
from sflow_rag.context import AppContext
from sflow_rag.knowledge import repository, usage_logs
from sflow_rag.knowledge.ai_schemas import AiUsage, DailyCalls
from sflow_rag.llm.keys import KeySource

MONTH_PATTERN = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
"""Tháng dạng `yyyy-MM`."""

BYTES_PER_MB = 1024 * 1024
"""Số byte của 1 MB."""

MB_DIGITS = 1
"""Số chữ số thập phân của dung lượng, MB."""


def build_usage(context: AppContext, tenant: TenantRuntime, month: str | None) -> AiUsage:
    """Số liệu một tháng; bỏ trống `month` là tháng hiện tại theo giờ Việt Nam.

    Raises:
        AppError: 400 khi tháng sai dạng `yyyy-MM` hoặc ở tương lai.
    """
    today = today_in_vietnam()
    current_month = today.strftime("%Y-%m")
    wanted = current_month if month is None else month.strip()
    first_day = _first_day(wanted, current_month)
    next_month = first_day_of_next_month(first_day)
    is_current = wanted == current_month
    platform_usage = context.usage.current(tenant.tenant_code) if is_current else None
    usage = platform_usage or context.usage.of_month(tenant.tenant_code, wanted)
    key_source = context.models.key_source(tenant.tenant_code)
    package = tenant.package
    with context.pools.connection(tenant) as connection:
        counts = repository.status_counts(connection)
        chunk_used = repository.used_chunks(connection) if is_current else usage.knowledge_chunk_count
        storage_bytes = repository.knowledge_bytes(connection)
        tokens = usage_logs.month_tokens(connection, first_day, next_month)
        per_day = usage_logs.daily_questions(connection, first_day, next_month)
    last_day = today if is_current else next_month - timedelta(days=1)
    daily_reached = key_source is KeySource.PLATFORM_KEY and context.daily_cap.question_blocked()
    average = tokens.question_tokens // tokens.questions if tokens.questions else 0
    return AiUsage(
        month=wanted,
        months=usage.months,
        has_data=usage.has_data,
        key_mode=key_source,
        package_name=package.package_name,
        ai_call_used=usage.ai_call_count,
        ai_call_limit=package.max_ai_calls_per_month,
        reset_date=next_month.isoformat(),
        chunk_used=chunk_used,
        chunk_limit=package.max_knowledge_chunks,
        document_total=sum(counts.values()),
        document_indexed=counts.get("INDEXED", 0),
        document_processing=counts.get("UPLOADED", 0) + counts.get("PROCESSING", 0),
        document_failed=counts.get("FAILED", 0),
        knowledge_storage_mb=round(storage_bytes / BYTES_PER_MB, MB_DIGITS),
        storage_limit_gb=package.storage_limit_gb,
        token_total=tokens.token_total,
        token_average_per_call=average,
        daily=_daily(first_day, last_day, per_day) if usage.has_data else [],
        platform_daily_limit_reached=daily_reached,
        platform_reset_at=context.daily_cap.reset_at() if daily_reached else None,
    )


def _first_day(month: str, current_month: str) -> date:
    """Ngày đầu của tháng `yyyy-MM`; tháng sai dạng hay ở tương lai thì báo lỗi ô `month`."""
    if not MONTH_PATTERN.match(month):
        raise bad_request([FieldProblem("month", "month_format")])
    if month > current_month:
        raise bad_request([FieldProblem("month", "month_future")])
    year, month_number = (int(part) for part in month.split("-"))
    return date(year, month_number, 1)


def _daily(first_day: date, last_day: date, per_day: dict[date, int]) -> list[DailyCalls]:
    """Mỗi ngày từ đầu tháng tới `last_day` một dòng, ngày không có lượt hỏi ghi 0."""
    days: list[DailyCalls] = []
    day = first_day
    while day <= last_day:
        days.append(DailyCalls(date=day.isoformat(), calls=per_day.get(day, 0)))
        day += timedelta(days=1)
    return days
