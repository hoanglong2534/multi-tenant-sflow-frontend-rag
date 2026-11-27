"""Gọi ticket-service: dung lượng tệp đính kèm đơn (điểm cuối nội bộ); các danh sách đơn, chi tiết đơn, cấu trúc mẫu
đơn (API công khai, như trình duyệt gọi) cho bốn hàm tra cứu của trợ lý và khối tài liệu liên quan. Mọi lời gọi chuyển
tiếp mã thông báo của người đang thao tác — ticket-service lấy doanh nghiệp và tự kiểm quyền, phạm vi xem đơn từ chính
mã đó.
"""

from sflow_rag.clients.http import CallContext, QueryParams, ServiceClient, UpstreamResponseError
from sflow_rag.clients.schemas import AttachmentStorage, FormStructure, TicketDetailView, TicketListRow

LOOKUP_PAGE_SIZE = 10
"""Số đơn tối đa mỗi danh sách trợ lý đọc."""

CODE_SEARCH_PAGE_SIZE = 5
"""Số dòng đọc khi dò một mã đơn trong danh sách."""

NEWEST_FIRST = "submittedAt,desc"
"""Sắp đơn gửi gần nhất lên đầu."""

FORBIDDEN = 403
"""Mã HTTP khi người gọi không có quyền xem danh sách."""

TICKET_API_PREFIX = "/api/tickets"
"""Tiền tố đường API đơn khi gọi thẳng ticket-service trong cụm.

Trình duyệt gọi `/api/t/tickets`, nhưng ticket-service chỉ nhận `/api/tickets` (cổng vào bỏ đoạn `/t` trước khi
chuyển tiếp) — rag gọi thẳng service nên dùng đường của service; service đổi đường thì chỉ sửa hằng này.
"""

ALL_TICKETS_PATH = TICKET_API_PREFIX
"""Toàn bộ đơn của doanh nghiệp — chỉ người có quyền xem mọi đơn."""

MINE_PATH = f"{TICKET_API_PREFIX}/mine"
"""Đơn người gọi đã gửi."""

ASSIGNED_PATH = f"{TICKET_API_PREFIX}/assigned"
"""Việc đang chờ người gọi xử lý."""

RELATED_PATH = f"{TICKET_API_PREFIX}/related"
"""Đơn người gọi gửi hoặc từng xử lý."""

DEPARTMENT_PATH = f"{TICKET_API_PREFIX}/department"
"""Đơn của các đơn vị người gọi đang làm trưởng."""


def _newest_with_statuses(statuses: list[str]) -> QueryParams:
    """Tham số tra một trang đơn mới nhất trước, lọc theo trạng thái; `statuses` rỗng = mọi trạng thái."""
    params: QueryParams = {"size": LOOKUP_PAGE_SIZE, "sort": NEWEST_FIRST}
    if statuses:
        params["status"] = statuses
    return params


class TicketClient:
    """Các điểm cuối của ticket-service mà rag-service dùng."""

    def __init__(self, client: ServiceClient) -> None:
        self._client = client

    def get_attachment_bytes(self, context: CallContext) -> int:
        """Tổng dung lượng tệp đính kèm đơn của doanh nghiệp người gọi, byte."""
        storage = self._client.get_data("/internal/storage/ticket-attachments", AttachmentStorage, context)
        return storage.total_bytes

    def list_mine(self, context: CallContext, statuses: list[str]) -> list[TicketListRow]:
        """Đơn người gọi đã gửi, kể cả nháp, mới nhất trước; `statuses` rỗng = mọi trạng thái."""
        return self._client.get_list(MINE_PATH, TicketListRow, context, _newest_with_statuses(statuses))

    def list_assigned(self, context: CallContext) -> list[TicketListRow]:
        """Bước đang giao cho người gọi — ticket-service sắp quá hạn lên đầu."""
        return self._client.get_list(ASSIGNED_PATH, TicketListRow, context, {"size": LOOKUP_PAGE_SIZE})

    def list_department(self, context: CallContext, statuses: list[str]) -> list[TicketListRow]:
        """Đơn của các đơn vị người gọi đang làm trưởng.

        Raises:
            UpstreamResponseError: 403 khi người gọi không có quyền xem đơn đơn vị hoặc không phụ trách đơn vị nào.
        """
        return self._client.get_list(DEPARTMENT_PATH, TicketListRow, context, _newest_with_statuses(statuses))

    def find_ticket_id(self, context: CallContext, ticket_code: str, can_view_all: bool) -> int | None:
        """Khoá của đơn có mã trùng khít, dò lần lượt các danh sách người gọi xem được (không có điểm cuối tra theo
        mã); danh sách nào bị từ chối thì dò danh sách kế. `None` khi không thấy ở danh sách nào."""
        paths = [RELATED_PATH, DEPARTMENT_PATH, ASSIGNED_PATH]
        if can_view_all:
            paths.insert(0, ALL_TICKETS_PATH)
        params: QueryParams = {"q": ticket_code, "size": CODE_SEARCH_PAGE_SIZE}
        for path in paths:
            try:
                rows = self._client.get_list(path, TicketListRow, context, params)
            except UpstreamResponseError as error:
                if error.status_code == FORBIDDEN:
                    continue
                raise
            match = next((row for row in rows if row.ticket_code == ticket_code), None)
            if match is not None:
                return match.id
        return None

    def get_form(self, context: CallContext, form_id: int) -> FormStructure:
        """Cấu trúc một phiên bản mẫu đơn đang dùng, như trang soạn đơn đọc.

        Raises:
            UpstreamResponseError: 404 khi phiên bản không có hoặc không còn là bản đang dùng.
        """
        return self._client.get_data(f"{TICKET_API_PREFIX}/form-catalog/{form_id}", FormStructure, context)

    def get_detail(self, context: CallContext, ticket_id: int) -> TicketDetailView:
        """Chi tiết một đơn.

        Raises:
            UpstreamResponseError: 404 khi đơn không có hoặc nằm ngoài phạm vi xem của người gọi.
        """
        return self._client.get_data(f"{TICKET_API_PREFIX}/{ticket_id}", TicketDetailView, context)
