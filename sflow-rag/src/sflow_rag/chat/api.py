"""Điểm cuối hỏi đáp dưới `/api/t/ai`: phiên của chính người gọi, tin nhắn, hỏi trợ lý, đánh giá câu trả lời, kiểm lại
nguồn trích dẫn, tài liệu liên quan tới loại đơn. Chỉ nhận tham số, kiểm quyền hỏi trợ lý và gọi tầng nghiệp vụ."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, Path, Query, status

from sflow_rag.chat import ask as ask_flow
from sflow_rag.chat import related, service
from sflow_rag.chat.schemas import AskInput, RatingInput, RenameInput
from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.common.envelope import ok
from sflow_rag.common.paging import DEFAULT_PAGE_SIZE, SortDirection, SortOrder, parse_page_request
from sflow_rag.deps import CallContextDep, ContextDep, TenantDep, require_permission

router = APIRouter(prefix="/api/t/ai", tags=["Hỏi đáp"])

QUERY = "KNOWLEDGE_QUERY"
"""Quyền hỏi trợ lý ảo."""

MESSAGE_PAGE_SIZE = 50
"""Số tin nhắn mỗi lô mặc định."""

MESSAGE_SORT_FIELDS = {"createdAt"}
"""Trường sắp xếp được phép của tin nhắn."""

OLDEST_FIRST = [SortOrder("createdAt", SortDirection.ASC)]
"""Thứ tự mặc định của tin nhắn: cũ nhất trước. Giao diện gửi `createdAt,desc` để lấy lô mới nhất trước."""

AskerDep = Annotated[AccessProfile, Depends(require_permission(QUERY))]
SessionId = Annotated[int, Path(description="Khoá phiên hỏi đáp")]


@router.get(
    "/sessions",
    summary="Các phiên hỏi đáp của chính mình kèm hạn mức lượt hỏi",
    description=(
        "Cập nhật gần nhất trước. `q` tìm trong tiêu đề và câu hỏi (không phân biệt dấu); `from`, `to` lọc theo ngày "
        "cập nhật (`yyyy-MM-dd`, giờ Việt Nam). `meta.quota`: nguồn khoá, lượt đã dùng / hạn mức, ngày đặt lại, trần "
        "ngày toàn nền tảng, số tài liệu đang xử lý / dùng được."
    ),
)
def list_sessions(
    profile: AskerDep,
    tenant: TenantDep,
    context: ContextDep,
    q: Annotated[str | None, Query(max_length=255)] = None,
    from_date: Annotated[date | None, Query(alias="from")] = None,
    to_date: Annotated[date | None, Query(alias="to")] = None,
    page: int = 0,
    size: int = DEFAULT_PAGE_SIZE,
) -> dict[str, Any]:
    """Một trang phiên."""
    page_request = parse_page_request(page, size, None, set(), [])
    result = service.list_sessions(context, tenant, profile, q, from_date, to_date, page_request)
    meta = {**result.meta.model_dump(mode="json"), "quota": result.quota.model_dump(mode="json")}
    return ok([row.model_dump(mode="json") for row in result.rows], meta)


@router.post(
    "/sessions",
    status_code=status.HTTP_201_CREATED,
    summary="Mở phiên hỏi đáp — khi gửi câu hỏi đầu",
)
def create_session(profile: AskerDep, tenant: TenantDep, context: ContextDep) -> dict[str, Any]:
    """Phiên rỗng của người gọi."""
    return ok(service.create_session(context, tenant, profile).model_dump(mode="json"))


@router.put(
    "/sessions/{session_id}",
    summary="Đổi tên phiên",
    description="Lỗi: 400 MSG-58 tiêu đề ngoài 1–255 ký tự · 404 MSG-32 phiên của người khác.",
)
def rename_session(
    session_id: SessionId,
    body: Annotated[RenameInput, Body()],
    profile: AskerDep,
    tenant: TenantDep,
    context: ContextDep,
) -> dict[str, Any]:
    """Phiên sau khi đổi tên."""
    return ok(service.rename_session(context, tenant, profile, session_id, body.title).model_dump(mode="json"))


@router.delete(
    "/sessions/{session_id}",
    summary="Xoá phiên và mọi tin nhắn",
    description="Trả `data: null`. Lỗi: 404 MSG-32 phiên của người khác.",
)
def delete_session(session_id: SessionId, profile: AskerDep, tenant: TenantDep, context: ContextDep) -> dict[str, Any]:
    """Xoá phiên."""
    service.delete_session(context, tenant, profile, session_id)
    return ok(None)


@router.get(
    "/sessions/{session_id}/messages",
    summary="Tin nhắn của một phiên kèm bản chụp nguồn",
    description="Mặc định cũ nhất trước; `sort=createdAt,desc` lấy lô mới nhất trước. Lỗi: 404 MSG-32.",
)
def list_messages(
    session_id: SessionId,
    profile: AskerDep,
    tenant: TenantDep,
    context: ContextDep,
    page: int = 0,
    size: int = MESSAGE_PAGE_SIZE,
    sort: Annotated[list[str] | None, Query()] = None,
) -> dict[str, Any]:
    """Một trang tin nhắn."""
    page_request = parse_page_request(page, size, sort, MESSAGE_SORT_FIELDS, OLDEST_FIRST)
    messages, meta = service.list_messages(context, tenant, profile, session_id, page_request)
    return ok([message.model_dump(mode="json") for message in messages], meta.model_dump(mode="json"))


@router.post(
    "/sessions/{session_id}/messages",
    summary="Hỏi trợ lý",
    description=(
        'Thân `{"question": "…", "retryOfMessageId": null}`. Trả cả câu hỏi đã ghi lẫn câu trả lời. Câu hỏi về đơn '
        "(đơn của tôi, việc chờ tôi, đơn của đơn vị, một mã đơn) được tra bằng API đơn với mã thông báo của người "
        "hỏi — câu trả lời có `answerKind = TICKET_LOOKUP`, `functionCalled`, `ticketRefs`. Lỗi: 400 MSG-137 "
        "câu hỏi ngoài 3–2.000 ký tự · 404 MSG-32 · 429 MSG-44 hết lượt tháng · 429 MSG-122 nền tảng hết lượt chung "
        "trong ngày · 503 MSG-57 dịch vụ mô hình không phản hồi (câu hỏi vẫn được lưu, không trừ lượt)."
    ),
)
def ask(
    session_id: SessionId,
    body: Annotated[AskInput, Body()],
    profile: AskerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
) -> dict[str, Any]:
    """Câu hỏi và câu trả lời."""
    result = ask_flow.ask(context, tenant, profile, call, session_id, body)
    return ok(result.model_dump(mode="json"))


@router.put(
    "/messages/{message_id}/rating",
    summary="Đánh giá câu trả lời",
    description=(
        '`{"rating": "HELPFUL"}`, `NOT_HELPFUL` hoặc `null` để bỏ; ghi đè được. Lỗi: 400 MSG-58 tin nhắn là câu hỏi '
        "hoặc lời chào · 404 MSG-32 tin nhắn trong phiên của người khác."
    ),
)
def rate_message(
    message_id: Annotated[int, Path(description="Khoá tin nhắn")],
    body: Annotated[RatingInput, Body()],
    profile: AskerDep,
    tenant: TenantDep,
    context: ContextDep,
) -> dict[str, Any]:
    """Tin nhắn sau khi đánh giá."""
    return ok(service.rate_message(context, tenant, profile, message_id, body.rating).model_dump(mode="json"))


@router.get(
    "/related-documents",
    summary="Tài liệu liên quan tới mẫu đơn hoặc đơn — chỉ truy xuất",
    description=(
        "Gửi đúng một trong `formId` (trang soạn đơn) hoặc `ticketId` (chi tiết đơn). Câu tìm ghép từ tên mẫu đơn, tên "
        "lĩnh vực và tên bước đang xử lý — không lấy nội dung người dùng nhập. Tối đa 3 đoạn, mỗi tài liệu một đoạn, "
        "trong phạm vi đọc của người gọi; không gọi mô hình trả lời, không tính lượt. Lỗi: 400 MSG-58 thiếu hoặc thừa "
        "tham số · 404 MSG-32 mẫu đơn không còn dùng hoặc đơn ngoài phạm vi xem."
    ),
)
def related_documents(
    profile: AskerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
    form_id: Annotated[int | None, Query(alias="formId", ge=1, description="Khoá phiên bản mẫu đơn")] = None,
    ticket_id: Annotated[int | None, Query(alias="ticketId", ge=1, description="Khoá đơn")] = None,
) -> dict[str, Any]:
    """Các đoạn tài liệu liên quan."""
    excerpts = related.related_documents(context, tenant, profile, call, form_id, ticket_id)
    return ok([excerpt.model_dump(mode="json") for excerpt in excerpts])


@router.get(
    "/sources/{document_id}",
    summary="Kiểm lại một nguồn trích dẫn còn mở được không",
    description=(
        "`generation` là thế hệ tệp ghi trong nguồn. Tài liệu đã xoá, đã thay tệp khác thế hệ, chưa dùng được hoặc "
        "người gọi hết quyền đọc đều trả `available: false` và ba trường `null` — giống hệt nhau."
    ),
)
def check_source(
    document_id: Annotated[int, Path(description="Khoá tài liệu")],
    generation: Annotated[int, Query(ge=1, description="Thế hệ tệp ghi trong nguồn trích dẫn")],
    profile: AskerDep,
    tenant: TenantDep,
    context: ContextDep,
    call: CallContextDep,
) -> dict[str, Any]:
    """Tình trạng hiện tại của tài liệu nguồn."""
    result = service.check_source(context, tenant, profile, call, document_id, generation)
    return ok(result.model_dump(mode="json"))
