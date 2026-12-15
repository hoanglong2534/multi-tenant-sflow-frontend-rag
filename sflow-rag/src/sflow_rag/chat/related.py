"""Tài liệu liên quan tới loại đơn ở trang soạn đơn và trang chi tiết đơn: tối đa 3 tài liệu, mỗi tài liệu một đoạn
gần nhất, trong phạm vi đọc của người gọi.

Câu tìm ghép từ tên mẫu đơn, tên lĩnh vực và tên bước đang xử lý (lấy qua API đơn bằng mã thông báo của người gọi) —
không bao giờ từ nội dung người dùng nhập. Chỉ truy xuất: không gọi mô hình trả lời, không tính lượt hỏi. Véc-tơ câu
tìm đệm một ngày trên Redis theo doanh nghiệp, mã mẫu đơn, tên bước và phiên bản chỉ mục — mở lại trang không phải
nhúng lại.
"""

import hashlib
import json
import logging
import time
from dataclasses import dataclass
from http import HTTPStatus

from sflow_rag.chat.schemas import KnowledgeExcerpt
from sflow_rag.chat.snapshot import build_excerpt
from sflow_rag.clients.http import CallContext, UpstreamResponseError
from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.errors import AppError, FieldProblem, bad_request, not_found, unauthorized
from sflow_rag.context import AppContext
from sflow_rag.llm.embedding import LlmPermanentError, LlmTemporaryError
from sflow_rag.llm.keys import ModelSet
from sflow_rag.tenancy.llm_usage_log import UsageLog, elapsed_ms, record_usage

logger = logging.getLogger(__name__)

MAX_RELATED = 3
"""Số tài liệu liên quan tối đa."""

VECTOR_TTL_SECONDS = 24 * 3600
"""Thời hạn đệm véc-tơ câu tìm."""

HIGHLIGHT_MIN_SHARED_WORDS = 2
"""Câu tìm ngắn (tên mẫu đơn, lĩnh vực) nên chỉ cần chung hai từ là tô câu đó."""

REJECTED_WHILE_RELATING = "Dịch vụ mô hình ngôn ngữ từ chối khoá riêng khi tìm tài liệu liên quan tới loại đơn"
"""Nội dung nhật ký hoạt động khi khoá riêng bị từ chối lúc tìm tài liệu liên quan."""

RUNNING = "PENDING"
"""Trạng thái đơn còn bước đang xử lý — chỉ khi đó mới ghép tên bước hiện tại."""


@dataclass(frozen=True)
class RelatedTarget:
    """Câu tìm của một mẫu đơn (và bước đang xử lý nếu xem từ một đơn)."""

    form_code: str
    """Mã mẫu đơn — giống nhau ở mọi phiên bản nên đệm véc-tơ dùng chung giữa các phiên bản."""
    step_name: str | None
    """Tên bước đang xử lý; `None` ở trang soạn đơn hoặc đơn đã kết thúc."""
    query: str
    """Câu tìm: tên mẫu đơn, tên lĩnh vực, tên bước."""


def related_documents(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    call: CallContext,
    form_id: int | None,
    ticket_id: int | None,
) -> list[KnowledgeExcerpt]:
    """Tài liệu liên quan tới một mẫu đơn (`form_id`) hoặc một đơn (`ticket_id`). Dịch vụ nhúng lỗi thì trả rỗng — khối
    này chỉ là gợi ý, không làm hỏng trang đơn.

    Raises:
        AppError: 400 khi không gửi hoặc gửi cả hai tham số · 404 khi mẫu đơn không còn dùng hoặc đơn ngoài phạm vi
            xem của người gọi · 401 khi mã thông báo hết hạn giữa chừng.
    """
    if form_id is not None and ticket_id is None:
        target = _target_of_form(context, call, form_id)
    elif ticket_id is not None and form_id is None:
        target = _target_of_ticket(context, call, ticket_id)
    else:
        raise bad_request([FieldProblem("formId", "one_target")])
    vector = _query_vector(context, tenant, profile, target)
    if vector is None:
        return []
    with context.pools.connection(tenant) as connection:
        chunks = context.retriever.nearest_per_document(connection, profile, vector, MAX_RELATED)
    return [build_excerpt(chunk, target.query, HIGHLIGHT_MIN_SHARED_WORDS) for chunk in chunks]


def _target_of_form(context: AppContext, call: CallContext, form_id: int) -> RelatedTarget:
    try:
        form = context.ticket.get_form(call, form_id)
    except UpstreamResponseError as error:
        raise _lookup_error(error) from error
    category = form.category.category_name if form.category is not None else None
    return RelatedTarget(form.form_code, None, _join(form.form_name, category, None))


def _target_of_ticket(context: AppContext, call: CallContext, ticket_id: int) -> RelatedTarget:
    try:
        ticket = context.ticket.get_detail(call, ticket_id)
    except UpstreamResponseError as error:
        raise _lookup_error(error) from error
    step_name = None
    if ticket.status == RUNNING and ticket.current_step_id is not None:
        step_name = next((step.step_name for step in ticket.steps if step.id == ticket.current_step_id), None)
    category = ticket.form.category.category_name if ticket.form.category is not None else None
    return RelatedTarget(ticket.form.form_code, step_name, _join(ticket.form.form_name, category, step_name))


def _lookup_error(error: UpstreamResponseError) -> AppError:
    """ticket-service từ chối: mã thông báo hết hạn → 401; ngoài phạm vi hay không có → 404 như nhau."""
    if error.status_code == HTTPStatus.UNAUTHORIZED:
        return unauthorized()
    if error.status_code in (HTTPStatus.FORBIDDEN, HTTPStatus.NOT_FOUND):
        return not_found()
    return AppError(HTTPStatus.INTERNAL_SERVER_ERROR, "MSG-50")


def _join(*parts: str | None) -> str:
    return " ".join(part.strip() for part in parts if part and part.strip())


def _query_vector(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, target: RelatedTarget
) -> list[float] | None:
    """Véc-tơ câu tìm, ưu tiên bản đệm. Nhúng mới thì ghi nhật ký mức dùng; khoá nền tảng thì đếm vào trần ngày và
    hết chỗ trong ngày thì thôi. `None` khi không nhúng được."""
    key = _vector_cache_key(tenant.tenant_code, target, context.retriever.index_version)
    cached = context.cache.get(key)
    if cached is not None:
        return [float(value) for value in json.loads(cached)]
    try:
        models = context.models.resolve(tenant.tenant_code)
    except LlmPermanentError:
        context.audit.key_rejected_in_use(tenant.tenant_code, REJECTED_WHILE_RELATING)
        return None
    # Giữ chỗ trước khi gọi (đã tính lượt gọi này, kể cả khi lỗi) — xem còn chỗ rồi mới đếm thì hai yêu cầu cùng lúc
    # cùng lọt qua chỗ cuối cùng
    if not models.uses_tenant_key and not context.daily_cap.try_reserve(1):
        return None
    vector = _embed(context, tenant, profile, models, target.query)
    if vector is not None:
        context.cache.set(key, json.dumps(vector), VECTOR_TTL_SECONDS)
    return vector


def _embed(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, models: ModelSet, query: str
) -> list[float] | None:
    started = time.monotonic()
    result = "SUCCESS"
    tokens = 0
    vector: list[float] | None = None
    try:
        embedded = models.embedder.embed_query(query)
        vector, tokens = embedded.vectors[0], embedded.input_tokens
    except (LlmTemporaryError, LlmPermanentError) as error:
        result = "FAILED"
        logger.warning("Không nhúng được câu tìm tài liệu liên quan của %s: %s", tenant.tenant_code, error)
        if isinstance(error, LlmPermanentError) and models.uses_tenant_key:
            context.audit.key_rejected_in_use(tenant.tenant_code, REJECTED_WHILE_RELATING)
        if not models.uses_tenant_key:
            context.daily_cap.block_on_daily_quota(error)
    log = UsageLog(
        operation="QUERY_EMBEDDING",
        model=models.embedder.model_id,
        key_source=models.key_source.value,
        user_id=profile.user_id,
        input_tokens=tokens,
        latency_ms=elapsed_ms(started),
        result=result,
    )
    with context.pools.connection(tenant) as connection:
        record_usage(connection, log)
    return vector


def _vector_cache_key(tenant_code: str, target: RelatedTarget, index_version: str) -> str:
    """Khoá đệm véc-tơ: tên bước băm ngắn để khoá không có dấu cách, dấu tiếng Việt."""
    step_digest = hashlib.sha256((target.step_name or "").encode("utf-8")).hexdigest()[:16]
    return f"related-vector:{tenant_code}:{target.form_code}:{step_digest}:{index_version}"
