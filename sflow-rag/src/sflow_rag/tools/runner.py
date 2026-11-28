"""Chạy một yêu cầu gọi hàm của mô hình bằng API đơn của ticket-service, gửi kèm mã thông báo của người hỏi.

ticket-service tự kiểm quyền và phạm vi xem — kể cả lớp thứ hai "thật sự phụ trách đơn vị" — nên mô hình có bị dụ thế
nào cũng chỉ thấy đơn người hỏi được xem. Bị từ chối (403) hay không tìm thấy (404) thì hàm trả kết quả rỗng, không nói
lý do, để không lộ đơn có tồn tại hay không. Tham số mô hình điền được kiểm lại, tham số lạ bị bỏ.
"""

import re
from dataclasses import dataclass, field
from typing import Any

from sflow_rag.clients.http import CallContext, UpstreamResponseError
from sflow_rag.clients.schemas import AccessProfile, TicketDetailView, TicketListRow, TicketStepInfo
from sflow_rag.clients.ticket_client import TicketClient
from sflow_rag.common.errors import unauthorized
from sflow_rag.common.messages import Language
from sflow_rag.llm.chat import FunctionCall
from sflow_rag.tools.declarations import TICKET_CODE_PATTERN, TICKET_STATUSES, TicketFunction
from sflow_rag.tools.labels import (
    OVERDUE_LABELS,
    PRIORITY_LABELS,
    STEP_STATUS_LABELS,
    TICKET_STATUS_LABELS,
    label,
    local_time,
)

VIEW_ALL_PERMISSION = "TICKET_VIEW_ALL"
"""Quyền xem mọi đơn — người có quyền này được dò mã đơn trong danh sách toàn bộ đơn trước."""

UNAUTHORIZED = 401
"""Mã HTTP khi mã thông báo của người hỏi hết hạn."""

HIDDEN_STATUSES = (403, 404)
"""Mã HTTP được coi như "không có đơn nào" — không lộ lý do."""

TICKET_CODE = re.compile(TICKET_CODE_PATTERN)
"""Mã đơn hợp lệ."""

UNKNOWN_FUNCTION = {"error": "Hàm này không tồn tại."}
"""Kết quả khi mô hình gọi một hàm không được khai báo."""


@dataclass(frozen=True)
class ToolOutcome:
    """Kết quả một lần chạy hàm."""

    function: TicketFunction | None
    """Hàm đã chạy; `None` khi mô hình gọi hàm không tồn tại."""
    payload: dict[str, Any]
    """Kết quả gửi lại mô hình."""
    ticket_ids: dict[str, int] = field(default_factory=dict)
    """Khoá đơn theo mã đơn của mọi đơn có trong kết quả — để gắn liên kết mở đơn vào câu trả lời."""


class TicketLookup:
    """Chạy bốn hàm tra cứu đơn thay mặt một người hỏi."""

    def __init__(self, client: TicketClient, call: CallContext, profile: AccessProfile, language: Language) -> None:
        self._client = client
        self._call = call
        self._profile = profile
        self._language = language

    def run(self, request: FunctionCall) -> ToolOutcome:
        """Chạy một yêu cầu gọi hàm.

        Raises:
            AppError: 401 khi mã thông báo của người hỏi đã hết hạn giữa chừng.
            UpstreamUnavailableError: ticket-service không phản hồi.
        """
        try:
            function = TicketFunction(request.name)
        except ValueError:
            return ToolOutcome(function=None, payload=UNKNOWN_FUNCTION)
        try:
            return self._run(function, request.arguments)
        except UpstreamResponseError as error:
            if error.status_code == UNAUTHORIZED:
                raise unauthorized() from error
            if error.status_code in HIDDEN_STATUSES:
                return ToolOutcome(function=function, payload=_empty(function))
            raise

    def _run(self, function: TicketFunction, arguments: dict[str, Any]) -> ToolOutcome:
        if function is TicketFunction.MY_TICKETS:
            rows = self._client.list_mine(self._call, _statuses(arguments))
            return self._list_outcome(function, rows, with_creator=False)
        if function is TicketFunction.MY_PENDING_STEPS:
            return self._list_outcome(function, self._client.list_assigned(self._call), with_creator=True)
        if function is TicketFunction.DEPARTMENT_TICKETS:
            rows = self._client.list_department(self._call, _statuses(arguments))
            return self._list_outcome(function, rows, with_creator=True)
        return self._detail_outcome(arguments)

    def _list_outcome(self, function: TicketFunction, rows: list[TicketListRow], with_creator: bool) -> ToolOutcome:
        tickets = [self._row(row, with_creator) for row in rows]
        ticket_ids = {row.ticket_code: row.id for row in rows if row.ticket_code is not None}
        return ToolOutcome(function=function, payload={"tickets": tickets}, ticket_ids=ticket_ids)

    def _detail_outcome(self, arguments: dict[str, Any]) -> ToolOutcome:
        function = TicketFunction.TICKET_DETAIL
        code = arguments.get("ticketCode")
        if not isinstance(code, str) or TICKET_CODE.match(code.strip()) is None:
            return ToolOutcome(function=function, payload=_empty(function))
        ticket_code = code.strip().upper()
        can_view_all = VIEW_ALL_PERMISSION in self._profile.permissions
        ticket_id = self._client.find_ticket_id(self._call, ticket_code, can_view_all)
        if ticket_id is None:
            return ToolOutcome(function=function, payload=_empty(function))
        detail = self._client.get_detail(self._call, ticket_id)
        ticket_ids = {} if detail.ticket_code is None else {detail.ticket_code: detail.id}
        return ToolOutcome(function=function, payload={"ticket": self._detail(detail)}, ticket_ids=ticket_ids)

    def _row(self, row: TicketListRow, with_creator: bool) -> dict[str, Any]:
        language = self._language
        current = row.current_step
        item: dict[str, Any] = {
            "ticketCode": row.ticket_code,
            "formName": row.form.form_name,
            "status": label(TICKET_STATUS_LABELS, language, row.status),
            "submittedAt": local_time(row.submitted_at, language),
            "currentStep": None if current is None else f"{current.step_no}/{current.step_count} {current.step_name}",
            "assignee": None if row.assignee is None else row.assignee.full_name,
            "dueDate": local_time(row.due_date, language),
            "overdue": None if row.overdue is None else label(OVERDUE_LABELS, language, row.overdue),
            "priority": label(PRIORITY_LABELS, language, row.priority),
        }
        if with_creator:
            item["creator"] = row.creator.full_name
        return item

    def _detail(self, detail: TicketDetailView) -> dict[str, Any]:
        language = self._language
        return {
            "ticketCode": detail.ticket_code,
            "formName": detail.form.form_name,
            "category": None if detail.form.category is None else detail.form.category.category_name,
            "status": label(TICKET_STATUS_LABELS, language, detail.status),
            "priority": label(PRIORITY_LABELS, language, detail.priority),
            "creator": detail.creator.full_name,
            "submittedAt": local_time(detail.submitted_at, language),
            "completedAt": local_time(detail.completed_at, language),
            "steps": [self._step(step, step.id == detail.current_step_id) for step in detail.steps],
        }

    def _step(self, step: TicketStepInfo, is_current: bool) -> dict[str, Any]:
        language = self._language
        return {
            "stepNo": step.step_no,
            "stepName": step.step_name,
            "status": label(STEP_STATUS_LABELS, language, step.status),
            "current": is_current,
            "assignee": None if step.assignee is None else step.assignee.full_name,
            "onBehalfOf": None if step.delegated_from is None else step.delegated_from.full_name,
            "completedAt": local_time(step.completed_at, language),
            "dueDate": local_time(step.due_date, language),
        }


def _statuses(arguments: dict[str, Any]) -> list[str]:
    """Trạng thái lọc mô hình điền — chỉ giữ giá trị hợp lệ, bỏ lặp."""
    wanted = arguments.get("statuses")
    if not isinstance(wanted, list):
        return []
    valid = [item for item in wanted if isinstance(item, str) and item in TICKET_STATUSES]
    return list(dict.fromkeys(valid))


def _empty(function: TicketFunction) -> dict[str, Any]:
    """Kết quả rỗng — giống hệt nhau cho "không có" và "không được xem"."""
    if function is TicketFunction.TICKET_DETAIL:
        return {"ticket": None}
    return {"tickets": []}
