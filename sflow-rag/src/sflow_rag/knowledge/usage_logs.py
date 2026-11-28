"""Câu SQL đọc nhật ký mức dùng mô hình (`llm_usage_logs`) cho trang mức dùng: cộng token và đếm lượt hỏi theo ngày
của một tháng (giờ Việt Nam). Ghi nhật ký ở tenancy/llm_usage_log.py.

Một lượt hỏi = một câu hỏi có gọi mô hình trả lời — đếm theo câu hỏi (`chat_message_id`) có dòng `CHAT_ANSWER`, vì
câu có gọi hàm tra cứu đơn tốn hai, ba lượt gọi mô hình mà vẫn chỉ là một lượt hỏi.
"""

from dataclasses import dataclass
from datetime import date

from psycopg.rows import class_row

from sflow_rag.tenancy.pools import TenantConnection

VIETNAM_ZONE = "Asia/Ho_Chi_Minh"
"""Múi giờ để chia ngày, tháng."""

QUESTION_OPERATIONS = ("QUERY_EMBEDDING", "CHAT_ANSWER")
"""Các loại lượt gọi thuộc về một câu hỏi."""


@dataclass(frozen=True)
class MonthTokens:
    """Token của một tháng."""

    token_total: int
    """Tổng token vào và ra của mọi lượt gọi trong tháng (hỏi đáp, đánh chỉ mục, thử khoá)."""
    question_tokens: int
    """Token của riêng các lượt gọi thuộc câu hỏi."""
    questions: int
    """Số câu hỏi có gọi mô hình trả lời."""


@dataclass(frozen=True)
class _DayCount:
    day: date
    calls: int


def month_tokens(connection: TenantConnection, first_day: date, next_month: date) -> MonthTokens:
    """Token và số câu hỏi trong khoảng `[first_day, next_month)` theo ngày giờ Việt Nam."""
    row = connection.execute(
        """
        SELECT COALESCE(SUM(input_tokens + output_tokens), 0),
               COALESCE(SUM(input_tokens + output_tokens) FILTER (WHERE operation = ANY(%(question_ops)s)), 0),
               COUNT(DISTINCT chat_message_id) FILTER (WHERE operation = 'CHAT_ANSWER')
        FROM llm_usage_logs
        WHERE (created_at AT TIME ZONE %(zone)s)::date >= %(first)s
          AND (created_at AT TIME ZONE %(zone)s)::date < %(next)s
        """,
        {"question_ops": list(QUESTION_OPERATIONS), "zone": VIETNAM_ZONE, "first": first_day, "next": next_month},
    ).fetchone()
    if row is None:
        return MonthTokens(0, 0, 0)
    return MonthTokens(int(str(row[0])), int(str(row[1])), int(str(row[2])))


def daily_questions(connection: TenantConnection, first_day: date, next_month: date) -> dict[date, int]:
    """Số câu hỏi có gọi mô hình trả lời theo từng ngày (giờ Việt Nam) trong khoảng; ngày không có câu nào thì vắng."""
    sql_text = """
        SELECT (created_at AT TIME ZONE %(zone)s)::date AS day, COUNT(DISTINCT chat_message_id) AS calls
        FROM llm_usage_logs
        WHERE operation = 'CHAT_ANSWER'
          AND (created_at AT TIME ZONE %(zone)s)::date >= %(first)s
          AND (created_at AT TIME ZONE %(zone)s)::date < %(next)s
        GROUP BY day
    """
    params = {"zone": VIETNAM_ZONE, "first": first_day, "next": next_month}
    with connection.cursor(row_factory=class_row(_DayCount)) as cursor:
        rows = cursor.execute(sql_text, params).fetchall()
    return {row.day: row.calls for row in rows}
