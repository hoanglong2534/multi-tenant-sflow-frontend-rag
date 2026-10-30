"""Nhãn hai ngôn ngữ cho trạng thái đơn, trạng thái bước, độ ưu tiên, mức trễ hạn và cách ghi mốc thời gian — kết quả
hàm gửi mô hình đã là chữ người đọc được, để câu trả lời không lộ mã kỹ thuật như `PENDING`."""

from datetime import datetime

from sflow_rag.common.clock import VIETNAM_TIME
from sflow_rag.common.messages import Language

TICKET_STATUS_LABELS = {
    Language.VI: {
        "DRAFT": "Nháp",
        "PENDING": "Đang xử lý",
        "REVISION_REQUESTED": "Chờ hiệu chỉnh",
        "APPROVED": "Đã duyệt",
        "REJECTED": "Bị từ chối",
        "CANCELLED": "Đã huỷ",
        "RECALLED": "Đã thu hồi",
    },
    Language.EN: {
        "DRAFT": "Draft",
        "PENDING": "In progress",
        "REVISION_REQUESTED": "Revision requested",
        "APPROVED": "Approved",
        "REJECTED": "Rejected",
        "CANCELLED": "Cancelled",
        "RECALLED": "Recalled",
    },
}
"""Trạng thái đơn."""

STEP_STATUS_LABELS = {
    Language.VI: {
        "WAITING": "Chưa tới",
        "IN_PROGRESS": "Đang xử lý",
        "DONE": "Đã xong",
        "FORWARDED": "Đã chuyển tiếp",
        "SKIPPED": "Bỏ qua",
    },
    Language.EN: {
        "WAITING": "Waiting",
        "IN_PROGRESS": "In progress",
        "DONE": "Done",
        "FORWARDED": "Forwarded",
        "SKIPPED": "Skipped",
    },
}
"""Trạng thái bước của đơn."""

PRIORITY_LABELS = {
    Language.VI: {"LOW": "Thấp", "NORMAL": "Bình thường", "HIGH": "Cao", "URGENT": "Khẩn"},
    Language.EN: {"LOW": "Low", "NORMAL": "Normal", "HIGH": "High", "URGENT": "Urgent"},
}
"""Độ ưu tiên."""

OVERDUE_LABELS = {
    Language.VI: {"OVERDUE": "Quá hạn", "NEAR": "Sắp tới hạn"},
    Language.EN: {"OVERDUE": "Overdue", "NEAR": "Due soon"},
}
"""Mức trễ hạn của bước đang xử lý."""

TIME_FORMATS = {Language.VI: "%H:%M %d/%m/%Y", Language.EN: "%H:%M %Y-%m-%d"}
"""Cách ghi mốc thời gian theo ngôn ngữ, giờ Việt Nam."""


def label(labels: dict[Language, dict[str, str]], language: Language, code: str) -> str:
    """Nhãn của một mã; mã lạ (service thêm giá trị mới) thì giữ nguyên mã."""
    return labels[language].get(code, code)


def local_time(moment: datetime | None, language: Language) -> str | None:
    """Mốc thời gian theo giờ Việt Nam; `None` giữ nguyên."""
    if moment is None:
        return None
    return moment.astimezone(VIETNAM_TIME).strftime(TIME_FORMATS[language])
