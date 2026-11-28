"""Danh sách đơn và chi tiết đơn của BE giả lập — vai ticket-service cho bốn hàm tra cứu của trợ lý.

Luật phạm vi giản lược nhưng giữ đúng ý của service thật: *của tôi* = người gửi (kể cả nháp); *chờ tôi* = người đang
giữ bước của đơn đang chạy; *đơn vị* = có quyền xem đơn đơn vị **và** đang làm trưởng (gồm đơn vị con), không thì 403;
*toàn bộ* = có quyền xem mọi đơn, không thì 403; *chi tiết* = người gửi, người từng giữ bước, trưởng đơn vị của người
gửi có quyền xem đơn đơn vị, hoặc người xem được mọi đơn — ngoài phạm vi trả 404 như đơn không tồn tại.
"""

import math
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any

from dev.be_stub.builders import build_access_profile
from dev.be_stub.seed import SeedData, SeedTenant, SeedTicket, SeedTicketStep

VIEW_DEPT = "TICKET_VIEW_DEPT"
"""Quyền xem đơn của đơn vị mình phụ trách."""

VIEW_ALL = "TICKET_VIEW_ALL"
"""Quyền xem mọi đơn."""

NEAR_DUE_SHARE = 0.25
"""Bước còn dưới chừng này phần thời hạn thì là sắp tới hạn."""

DEFAULT_PAGE_SIZE = 20
"""Số dòng mỗi trang khi không truyền `size`."""

MAX_PAGE_SIZE = 100
"""Số dòng mỗi trang tối đa."""

RUNNING_STATUSES = ("PENDING",)
"""Trạng thái đơn còn bước đang chờ người xử lý."""


class TicketList(StrEnum):
    """Năm danh sách đơn."""

    ALL = "all"
    MINE = "mine"
    ASSIGNED = "assigned"
    RELATED = "related"
    DEPARTMENT = "department"


class TicketAccessError(Exception):
    """Người gọi không được xem danh sách này (403)."""


@dataclass(frozen=True)
class Viewer:
    """Người gọi API đơn và phạm vi xem của họ."""

    user_id: int
    permissions: frozenset[str]
    managed_department_ids: frozenset[int]
    """Các đơn vị người gọi làm trưởng và mọi đơn vị con của chúng."""


@dataclass(frozen=True)
class ListQuery:
    """Tham số chung của các danh sách đơn."""

    q: str | None
    statuses: list[str]
    page: int
    size: int


def viewer_of(seed: SeedData, tenant: SeedTenant, user_id: int) -> Viewer | None:
    """Phạm vi xem của một người dùng; `None` khi không có người đó."""
    profile = build_access_profile(seed, tenant, user_id)
    if profile is None:
        return None
    managed = _with_children(tenant, set(profile.managed_department_ids))
    return Viewer(user_id, frozenset(profile.permissions), frozenset(managed))


def list_tickets(
    tenant: SeedTenant, viewer: Viewer, which: TicketList, query: ListQuery, now: datetime
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Một trang của một danh sách đơn kèm `meta` phân trang.

    Raises:
        TicketAccessError: danh sách đơn vị hoặc toàn bộ đơn mà người gọi không đủ quyền.
    """
    tickets = [ticket for ticket in tenant.tickets if _in_list(tenant, viewer, which, ticket)]
    tickets = [ticket for ticket in tickets if _matches(ticket, query)]
    tickets.sort(key=lambda ticket: _sort_key(which, ticket, now))
    size = min(max(query.size, 1), MAX_PAGE_SIZE)
    start = query.page * size
    rows = [list_row(tenant, ticket, now) for ticket in tickets[start : start + size]]
    meta = {
        "page": query.page,
        "size": size,
        "totalElements": len(tickets),
        "totalPages": math.ceil(len(tickets) / size),
        "sort": [],
    }
    return rows, meta


def find_visible(tenant: SeedTenant, viewer: Viewer, ticket_id: int) -> SeedTicket | None:
    """Đơn theo khoá nếu người gọi được xem; `None` khi không có hoặc ngoài phạm vi."""
    ticket = next((item for item in tenant.tickets if item.id == ticket_id), None)
    if ticket is None or not _can_view(tenant, viewer, ticket):
        return None
    return ticket


def list_row(tenant: SeedTenant, ticket: SeedTicket, now: datetime) -> dict[str, Any]:
    """Một dòng danh sách đơn theo khuôn của API đơn."""
    current = ticket.current_step()
    current_view = None
    if current is not None:
        current_view = {"stepNo": current.step_no, "stepCount": len(ticket.steps), "stepName": current.step_name}
    return {
        "id": ticket.id,
        "ticketCode": ticket.ticket_code,
        "form": {"id": ticket.form_id, "formName": ticket.form_name, "version": 1},
        "creator": _person(tenant, ticket.creator_id),
        "submittedAt": _moment(now, ticket.submitted_hours_ago),
        "updatedAt": _moment(now, ticket.created_hours_ago),
        "completedAt": _moment(now, ticket.completed_hours_ago),
        "status": ticket.status,
        "currentStep": current_view,
        "assignee": None if current is None else _person(tenant, current.assignee_id),
        "dueDate": None if current is None else _due(now, current),
        "overdue": None if current is None else _overdue(current),
        "priority": ticket.priority,
        "revisionsLeft": 3,
        "lastRevisionComment": None,
    }


def detail(tenant: SeedTenant, ticket: SeedTicket, now: datetime) -> dict[str, Any]:
    """Chi tiết đơn theo khuôn của API đơn — chỉ phần trợ lý đọc, cộng vài trường khung cho đủ dạng."""
    current = ticket.current_step()
    category = None if ticket.category_name is None else {"id": ticket.form_id, "categoryName": ticket.category_name}
    return {
        "id": ticket.id,
        "ticketCode": ticket.ticket_code,
        "status": ticket.status,
        "priority": ticket.priority,
        "version": 1,
        "form": {
            "id": ticket.form_id,
            "formCode": ticket.form_code,
            "formName": ticket.form_name,
            "version": 1,
            "category": category,
        },
        "creator": _person(tenant, ticket.creator_id),
        "createdAt": _moment(now, ticket.created_hours_ago),
        "submittedAt": _moment(now, ticket.submitted_hours_ago),
        "completedAt": _moment(now, ticket.completed_hours_ago),
        "currentStepId": None if current is None else current.id,
        "steps": [_step_view(tenant, step, now) for step in ticket.steps],
        "attachments": [],
        "allowedActions": [],
    }


def form_structure(tenant: SeedTenant, form_id: int) -> dict[str, Any] | None:
    """Cấu trúc một mẫu đơn đang dùng theo khuôn của danh mục mẫu đơn — dựng từ các đơn mẫu (BE giả lập không có bảng
    mẫu đơn riêng); không có đơn nào dùng mẫu đó thì `None`. Danh sách trường để rỗng — trợ lý không đọc."""
    ticket = next((item for item in tenant.tickets if item.form_id == form_id), None)
    if ticket is None:
        return None
    category = None if ticket.category_name is None else {"id": ticket.form_id, "categoryName": ticket.category_name}
    return {
        "id": ticket.form_id,
        "formCode": ticket.form_code,
        "formName": ticket.form_name,
        "version": 1,
        "category": category,
        "fields": [],
    }


def _in_list(tenant: SeedTenant, viewer: Viewer, which: TicketList, ticket: SeedTicket) -> bool:
    is_draft = ticket.status == "DRAFT"
    if which is TicketList.MINE:
        return ticket.creator_id == viewer.user_id
    if which is TicketList.ASSIGNED:
        current = ticket.current_step()
        return ticket.status in RUNNING_STATUSES and current is not None and current.assignee_id == viewer.user_id
    if which is TicketList.RELATED:
        return not is_draft and (ticket.creator_id == viewer.user_id or _handled_by(ticket, viewer.user_id))
    if which is TicketList.DEPARTMENT:
        if VIEW_DEPT not in viewer.permissions or not viewer.managed_department_ids:
            raise TicketAccessError
        return not is_draft and _creator_department(tenant, ticket) in viewer.managed_department_ids
    if VIEW_ALL not in viewer.permissions:
        raise TicketAccessError
    return not is_draft or ticket.creator_id == viewer.user_id


def _can_view(tenant: SeedTenant, viewer: Viewer, ticket: SeedTicket) -> bool:
    if ticket.creator_id == viewer.user_id:
        return True
    if ticket.status == "DRAFT":
        return False
    if any(step.assignee_id == viewer.user_id for step in ticket.steps):
        return True
    if VIEW_ALL in viewer.permissions:
        return True
    in_scope = _creator_department(tenant, ticket) in viewer.managed_department_ids
    return VIEW_DEPT in viewer.permissions and in_scope


def _handled_by(ticket: SeedTicket, user_id: int) -> bool:
    return any(step.assignee_id == user_id and step.status in ("DONE", "FORWARDED") for step in ticket.steps)


def _creator_department(tenant: SeedTenant, ticket: SeedTicket) -> int | None:
    creator = tenant.find_user(ticket.creator_id)
    return None if creator is None else creator.department_id


def _matches(ticket: SeedTicket, query: ListQuery) -> bool:
    if query.statuses and ticket.status not in query.statuses:
        return False
    if query.q:
        return ticket.ticket_code is not None and query.q.lower() in ticket.ticket_code.lower()
    return True


def _sort_key(which: TicketList, ticket: SeedTicket, now: datetime) -> tuple[float, ...]:
    """Việc chờ tôi: quá hạn lên đầu rồi hạn gần nhất; các danh sách khác: gửi gần nhất trước, nháp theo lúc tạo."""
    if which is TicketList.ASSIGNED:
        current = ticket.current_step()
        due = current.due_in_hours if current is not None and current.due_in_hours is not None else math.inf
        return (due,)
    hours_ago = ticket.submitted_hours_ago if ticket.submitted_hours_ago is not None else ticket.created_hours_ago
    return (hours_ago,)


def _with_children(tenant: SeedTenant, roots: set[int]) -> set[int]:
    result = set(roots)
    added = True
    while added:
        children = {item.id for item in tenant.departments if item.parent_id in result and item.id not in result}
        result |= children
        added = bool(children)
    return result


def _person(tenant: SeedTenant, user_id: int | None) -> dict[str, Any] | None:
    if user_id is None:
        return None
    seed_user = tenant.find_user(user_id)
    full_name = seed_user.full_name if seed_user is not None else f"#{user_id}"
    return {"id": user_id, "fullName": full_name, "avatarUrl": None}


def _moment(now: datetime, hours_ago: int | None) -> str | None:
    if hours_ago is None:
        return None
    return _iso(now - timedelta(hours=hours_ago))


def _due(now: datetime, step: SeedTicketStep) -> str | None:
    if step.due_in_hours is None:
        return None
    return _iso(now + timedelta(hours=step.due_in_hours))


def _overdue(step: SeedTicketStep) -> str | None:
    if step.due_in_hours is None:
        return None
    if step.due_in_hours < 0:
        return "OVERDUE"
    total_hours = step.due_in_hours + (step.started_hours_ago or 0)
    if total_hours > 0 and step.due_in_hours < total_hours * NEAR_DUE_SHARE:
        return "NEAR"
    return None


def _step_view(tenant: SeedTenant, step: SeedTicketStep, now: datetime) -> dict[str, Any]:
    return {
        "id": step.id,
        "stepNo": step.step_no,
        "stepName": step.step_name,
        "status": step.status,
        "assignee": _person(tenant, step.assignee_id),
        "delegatedFrom": _person(tenant, step.delegated_from_id),
        "startedAt": _moment(now, step.started_hours_ago),
        "completedAt": _moment(now, step.completed_hours_ago),
        "dueDate": _due(now, step),
    }


def _iso(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")
