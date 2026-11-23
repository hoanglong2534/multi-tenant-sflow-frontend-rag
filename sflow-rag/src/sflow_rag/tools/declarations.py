"""Khai báo bốn hàm tra cứu đơn cho mô hình: tên, mô tả khi nào dùng, lược đồ tham số.

Không có hàm nào ghi dữ liệu — mô hình không có đường nào để duyệt, tạo hay sửa đơn. Không hàm nào nhận người dùng hay
đơn vị làm tham số: người hỏi luôn là người trong mã thông báo, đơn vị là các đơn vị người đó đang làm trưởng.
"""

from enum import StrEnum

from sflow_rag.llm.chat import FunctionSpec


class TicketFunction(StrEnum):
    """Bốn hàm tra cứu đơn — tên cũng là giá trị ghi vào cột hàm đã gọi của câu trả lời."""

    MY_TICKETS = "MY_TICKETS"
    MY_PENDING_STEPS = "MY_PENDING_STEPS"
    TICKET_DETAIL = "TICKET_DETAIL"
    DEPARTMENT_TICKETS = "DEPARTMENT_TICKETS"


TICKET_STATUSES = ("DRAFT", "PENDING", "REVISION_REQUESTED", "APPROVED", "REJECTED", "CANCELLED", "RECALLED")
"""Bảy trạng thái đơn mô hình được dùng để lọc."""

TICKET_CODE_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9_-]{1,29}-[0-9]{6}-[0-9]{4}$"
"""Mã đơn dạng `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`. Mã mẫu theo đúng luật của service mẫu đơn: 2–30 ký tự chữ, số, `_`, `-`,
được bắt đầu bằng chữ số — ví dụ `NGHI-PHEP-202611-0001`."""

_STATUS_FILTER = {
    "type": "array",
    "items": {"type": "string", "enum": list(TICKET_STATUSES)},
    "description": (
        "Chỉ lấy đơn ở các trạng thái này; bỏ trống để lấy mọi trạng thái. DRAFT nháp, PENDING đang xử lý, "
        "REVISION_REQUESTED chờ người gửi hiệu chỉnh, APPROVED đã duyệt, REJECTED bị từ chối, CANCELLED đã huỷ, "
        "RECALLED đã thu hồi."
    ),
}

TICKET_FUNCTIONS: tuple[FunctionSpec, ...] = (
    FunctionSpec(
        name=TicketFunction.MY_TICKETS,
        description=(
            "Liệt kê tối đa 10 đơn gần nhất do chính người đang hỏi gửi (kể cả nháp), kèm trạng thái, bước đang xử lý, "
            "người đang giữ bước, hạn. Dùng khi người dùng hỏi về đơn của mình: đơn đã gửi, đơn tới đâu rồi, đã duyệt "
            "chưa."
        ),
        parameters={"type": "object", "properties": {"statuses": _STATUS_FILTER}},
    ),
    FunctionSpec(
        name=TicketFunction.MY_PENDING_STEPS,
        description=(
            "Liệt kê tối đa 10 việc đang chờ chính người đang hỏi xử lý (bước đơn đang giao cho họ), quá hạn trước. "
            "Dùng khi người dùng hỏi có việc gì đang chờ mình duyệt hay xử lý."
        ),
        parameters={"type": "object", "properties": {}},
    ),
    FunctionSpec(
        name=TicketFunction.TICKET_DETAIL,
        description=(
            "Xem tiến độ một đơn theo mã đơn: trạng thái, các bước, ai đang giữ bước, hạn. Chỉ xem được đơn người "
            "đang hỏi có quyền xem. Dùng khi câu hỏi nêu một mã đơn."
        ),
        parameters={
            "type": "object",
            "properties": {
                "ticketCode": {
                    "type": "string",
                    "pattern": TICKET_CODE_PATTERN,
                    "description": "Mã đơn đúng như người dùng viết, ví dụ NGHI_PHEP-202610-0001",
                }
            },
            "required": ["ticketCode"],
        },
    ),
    FunctionSpec(
        name=TicketFunction.DEPARTMENT_TICKETS,
        description=(
            "Liệt kê tối đa 10 đơn gần nhất của nhân viên thuộc các đơn vị mà người đang hỏi đang làm trưởng (gồm đơn "
            "vị con). Người không phụ trách đơn vị nào nhận danh sách rỗng. Dùng khi người dùng hỏi về đơn của phòng, "
            "bộ phận, nhân viên cấp dưới."
        ),
        parameters={"type": "object", "properties": {"statuses": _STATUS_FILTER}},
    ),
)
"""Bốn hàm khai báo cho mô hình trong mọi lượt hỏi."""
