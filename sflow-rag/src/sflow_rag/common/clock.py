"""Ngày giờ theo giờ Việt Nam — ngày hiệu lực, hết hạn của doanh nghiệp và kỳ thống kê đều tính theo giờ này."""

from datetime import UTC, date, datetime, timedelta, timezone

VIETNAM_TIME = timezone(timedelta(hours=7), name="Asia/Ho_Chi_Minh")
"""Giờ Việt Nam — không đổi giờ theo mùa nên dùng độ lệch cố định, không cần cơ sở dữ liệu múi giờ."""


def now_utc() -> datetime:
    """Thời điểm hiện tại, múi giờ UTC."""
    return datetime.now(UTC)


DECEMBER = 12
"""Tháng cuối năm — tháng sau là tháng 1 năm sau."""


def today_in_vietnam() -> date:
    """Ngày hôm nay theo giờ Việt Nam."""
    return now_utc().astimezone(VIETNAM_TIME).date()


def first_day_of_next_month(day: date) -> date:
    """Ngày 1 của tháng sau tháng chứa `day` — ngày bộ đếm lượt hỏi đặt lại."""
    if day.month == DECEMBER:
        return date(day.year + 1, 1, 1)
    return date(day.year, day.month + 1, 1)
