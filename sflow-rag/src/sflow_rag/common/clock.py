"""Ngày giờ theo giờ Việt Nam — ngày hiệu lực, hết hạn của doanh nghiệp và kỳ thống kê đều tính theo giờ này."""

from datetime import UTC, date, datetime, timedelta, timezone

VIETNAM_TIME = timezone(timedelta(hours=7), name="Asia/Ho_Chi_Minh")
"""Giờ Việt Nam — không đổi giờ theo mùa nên dùng độ lệch cố định, không cần cơ sở dữ liệu múi giờ."""


def now_utc() -> datetime:
    """Thời điểm hiện tại, múi giờ UTC."""
    return datetime.now(UTC)


def today_in_vietnam() -> date:
    """Ngày hôm nay theo giờ Việt Nam."""
    return now_utc().astimezone(VIETNAM_TIME).date()
