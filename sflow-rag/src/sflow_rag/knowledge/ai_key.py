"""Nghiệp vụ khoá mô hình ngôn ngữ riêng của doanh nghiệp: xem dạng che, lưu (mã hoá rồi gửi org-service cất), gỡ, và
thử khoá bằng một lượt nhúng ngắn.

Khoá rõ chỉ tồn tại trong bộ nhớ lúc xử lý — không ghi vào nhật ký, không trả về, nhật ký hoạt động chỉ ghi việc đổi
khoá. Lưu hay gỡ thì xoá bản đệm để câu hỏi kế tiếp dùng ngay khoá mới.
"""

import time

from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.clock import now_utc
from sflow_rag.common.errors import AppError, FieldProblem, bad_request
from sflow_rag.context import AppContext
from sflow_rag.knowledge.ai_schemas import KEY_MAX_CHARS, KEY_MIN_CHARS, AiKeyConfig, AiKeyTestResult
from sflow_rag.llm.embedding import EmbeddingProvider, LlmPermanentError, LlmTemporaryError, usage_result_of
from sflow_rag.llm.keys import KeySource
from sflow_rag.security.crypto import encrypt_text
from sflow_rag.tenancy.llm_usage_log import UsageLog, elapsed_ms, record_usage

MASK_VISIBLE = 4
"""Số ký tự đầu và cuối của khoá được hiện trong bản che."""

MASK_DOTS = "••••••••••••"
"""Phần giữa của bản che."""

TEST_TEXT = "Kiểm tra khoá dịch vụ mô hình ngôn ngữ"
"""Chữ ngắn nhúng thử khi kiểm khoá."""

KEY_TEST_TIME_LIMIT_SECONDS = 25.0
"""Một lần gửi thử khoá (kể cả thử lại khi dịch vụ quá tải) xong trong chừng này giây — kịp trước khi giao diện dừng
chờ ở giây thứ 30."""

API_KEY_FIELD = "apiKey"
"""Tên ô khoá trong lỗi từng ô."""


def mask_key(api_key: str) -> str:
    """Bản che của khoá: 4 ký tự đầu, dãy chấm, 4 ký tự cuối."""
    return f"{api_key[:MASK_VISIBLE]}{MASK_DOTS}{api_key[-MASK_VISIBLE:]}"


def get_config(context: AppContext, tenant: TenantRuntime) -> AiKeyConfig:
    """Khoá đang dùng dạng che. Bản lưu không giải mã được thì chỉ hiện dãy chấm — người quản trị vẫn thấy là đang có
    khoá riêng để lưu lại hoặc gỡ."""
    config = context.models.config(tenant.tenant_code)
    if config.encrypted_key is None:
        return _platform_config()
    try:
        masked = mask_key(context.models.decrypt(config.encrypted_key))
    except LlmPermanentError:
        masked = MASK_DOTS
    return AiKeyConfig(mode=KeySource.TENANT_KEY, masked_key=masked, updated_at=config.updated_at)


def save_key(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, raw_key: str, ip_address: str | None
) -> AiKeyConfig:
    """Lưu khoá riêng: kiểm dạng, gửi thử một lượt nhúng, mã hoá, gửi org-service cất, xoá bản đệm, ghi nhật ký "đặt"
    hay "đổi" khoá.

    Raises:
        AppError: 400 khoá ngoài 20–340 ký tự, có khoảng trắng, hoặc bị dịch vụ từ chối.
    """
    api_key = raw_key.strip()
    _check_key_format(api_key)
    _reject_refused_key(context, tenant, profile, api_key)
    encrypted = encrypt_text(api_key, context.settings.aes_key)
    had_key = context.models.key_source(tenant.tenant_code) is KeySource.TENANT_KEY
    saved = context.org.put_llm_key(tenant.tenant_code, encrypted)
    context.models.forget(tenant.tenant_code)
    detail = "Đổi khoá riêng của dịch vụ mô hình ngôn ngữ" if had_key else "Đặt khoá riêng của dịch vụ mô hình ngôn ngữ"
    context.audit.key_changed(tenant.tenant_code, profile.user_id, detail, ip_address)
    return AiKeyConfig(mode=KeySource.TENANT_KEY, masked_key=mask_key(api_key), updated_at=saved.updated_at)


def remove_key(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, ip_address: str | None
) -> AiKeyConfig:
    """Gỡ khoá riêng, quay về khoá nền tảng. Doanh nghiệp vốn không có khoá riêng thì không ghi nhật ký."""
    had_key = context.models.key_source(tenant.tenant_code) is KeySource.TENANT_KEY
    context.org.delete_llm_key(tenant.tenant_code)
    context.models.forget(tenant.tenant_code)
    if had_key:
        detail = "Gỡ khoá riêng — quay về khoá của nền tảng"
        context.audit.key_changed(tenant.tenant_code, profile.user_id, detail, ip_address)
    return _platform_config()


def test_key(
    context: AppContext,
    tenant: TenantRuntime,
    profile: AccessProfile,
    raw_key: str | None,
    ip_address: str | None,
) -> AiKeyTestResult:
    """Gửi một lượt nhúng ngắn bằng khoá vừa nhập (không lưu) hoặc khoá đang lưu; ghi nhật ký mức dùng lượt thử. Khoá
    đang lưu bị từ chối thì ghi nhật ký hoạt động để người quản trị thấy.

    Dịch vụ báo hết hạn mức thì khoá vẫn đúng (dịch vụ đã nhận khoá rồi mới đếm lượt): trả "hợp lệ nhưng hết hạn mức"
    kèm mốc dịch vụ hẹn, không gộp vào "dịch vụ không phản hồi" — người quản trị cần biết chờ hay đổi khoá, không phải
    đi kiểm mạng.

    Raises:
        AppError: 400 khi không nhập khoá mà cũng chưa lưu khoá nào, hoặc khoá nhập sai dạng; 503 khi dịch vụ tạm
            không trả lời (không biết khoá đúng hay sai).
    """
    typed = (raw_key or "").strip()
    if typed:
        _check_key_format(typed)
        embedder: EmbeddingProvider | None = context.models.build_unsaved(typed).embedder
    else:
        embedder = _saved_embedder(context, tenant)
    if embedder is None:
        context.audit.key_rejected_on_test(tenant.tenant_code, profile.user_id, ip_address)
        return AiKeyTestResult(valid=False, latency_ms=None)
    try:
        latency_ms = _send_test(context, tenant, profile, embedder)
    except LlmTemporaryError as error:
        if error.rate_limited:
            return _quota_exhausted_result(error)
        raise AppError(503, "MSG-57") from error
    except LlmPermanentError:
        if not typed:
            context.audit.key_rejected_on_test(tenant.tenant_code, profile.user_id, ip_address)
        return AiKeyTestResult(valid=False, latency_ms=None)
    return AiKeyTestResult(valid=True, latency_ms=latency_ms)


def _quota_exhausted_result(error: LlmTemporaryError) -> AiKeyTestResult:
    """Kết quả thử của khoá đúng mà đã hết hạn mức: kèm mốc gọi lại khi dịch vụ có hẹn."""
    retry_at = now_utc() + error.retry_after if error.retry_after is not None else None
    return AiKeyTestResult(valid=True, latency_ms=None, quota_exhausted=True, retry_at=retry_at)


def _reject_refused_key(context: AppContext, tenant: TenantRuntime, profile: AccessProfile, api_key: str) -> None:
    """Gửi thử khoá sắp lưu; dịch vụ từ chối hẳn thì báo lỗi ngay ở ô khoá — lưu vào thì mọi câu hỏi sau đó đều lỗi.

    Dịch vụ tạm không trả lời (hết giờ, quá tải, hết hạn mức) thì vẫn cho lưu: chưa biết khoá sai, không chặn người
    quản trị vì dịch vụ chập chờn.

    Raises:
        AppError: 400 khi dịch vụ từ chối khoá.
    """
    embedder = context.models.build_unsaved(api_key).embedder
    try:
        _send_test(context, tenant, profile, embedder)
    except LlmTemporaryError:
        return  # chưa biết khoá đúng hay sai — vẫn cho lưu
    except LlmPermanentError as error:
        raise bad_request([FieldProblem(API_KEY_FIELD, "key_refused")]) from error


def _send_test(context: AppContext, tenant: TenantRuntime, profile: AccessProfile, embedder: EmbeddingProvider) -> int:
    """Gửi một lượt nhúng ngắn bằng khoá và ghi nhật ký mức dùng của lượt thử, kể cả khi lỗi; trả thời gian chờ, mili
    giây. Lỗi của dịch vụ để người gọi quyết báo gì.

    Raises:
        LlmTemporaryError: dịch vụ tạm không trả lời (hết giờ, quá tải, hết hạn mức).
        LlmPermanentError: dịch vụ từ chối khoá.
    """
    started = time.monotonic()
    try:
        embedder.embed_query(TEST_TEXT, deadline=started + KEY_TEST_TIME_LIMIT_SECONDS)
    except (LlmTemporaryError, LlmPermanentError) as error:
        _log_test(context, tenant, profile, embedder.model_id, started, usage_result_of(error))
        raise
    return _log_test(context, tenant, profile, embedder.model_id, started, "SUCCESS")


def _saved_embedder(context: AppContext, tenant: TenantRuntime) -> EmbeddingProvider | None:
    """Bộ nhúng của khoá đang lưu; `None` khi bản lưu không giải mã được (coi như khoá sai).

    Raises:
        AppError: 400 khi doanh nghiệp chưa lưu khoá riêng nào.
    """
    encrypted = context.models.config(tenant.tenant_code).encrypted_key
    if encrypted is None:
        raise bad_request([FieldProblem(API_KEY_FIELD, "no_saved_key")])
    try:
        api_key = context.models.decrypt(encrypted)
    except LlmPermanentError:
        return None
    return context.models.models_for_key(api_key).embedder


def _log_test(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, model: str, started: float, result: str
) -> int:
    latency_ms = elapsed_ms(started)
    log = UsageLog("KEY_TEST", model, "TENANT_KEY", latency_ms, result, user_id=profile.user_id)
    with context.pools.connection(tenant) as connection:
        record_usage(connection, log)
    return latency_ms


def _check_key_format(api_key: str) -> None:
    if any(character.isspace() for character in api_key):
        raise bad_request([FieldProblem(API_KEY_FIELD, "no_spaces")])
    if len(api_key) < KEY_MIN_CHARS:
        raise bad_request([FieldProblem(API_KEY_FIELD, "min_length", {"min": KEY_MIN_CHARS})])
    if len(api_key) > KEY_MAX_CHARS:
        raise bad_request([FieldProblem(API_KEY_FIELD, "max_length", {"max": KEY_MAX_CHARS})])


def _platform_config() -> AiKeyConfig:
    return AiKeyConfig(mode=KeySource.PLATFORM_KEY, masked_key=None, updated_at=None)
