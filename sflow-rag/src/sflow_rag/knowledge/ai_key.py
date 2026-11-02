"""Nghiệp vụ khoá mô hình ngôn ngữ riêng của doanh nghiệp: xem dạng che, lưu (mã hoá rồi gửi org-service cất), gỡ, và
thử khoá bằng một lượt nhúng ngắn.

Khoá rõ chỉ tồn tại trong bộ nhớ lúc xử lý — không ghi vào nhật ký, không trả về, nhật ký hoạt động chỉ ghi việc đổi
khoá. Lưu hay gỡ thì xoá bản đệm để câu hỏi kế tiếp dùng ngay khoá mới.
"""

import time

from sflow_rag.clients.schemas import AccessProfile, TenantRuntime
from sflow_rag.common.errors import AppError, FieldProblem, bad_request
from sflow_rag.context import AppContext
from sflow_rag.knowledge import usage_logs
from sflow_rag.knowledge.ai_schemas import AiKeyConfig, AiKeyTestResult
from sflow_rag.llm.embedding import EmbeddingProvider, LlmPermanentError, LlmTemporaryError
from sflow_rag.llm.keys import KeySource
from sflow_rag.security.crypto import NONCE_BYTES, TAG_BYTES, DecryptionError, decrypt_text, encrypt_text

KEY_MIN_CHARS = 20
"""Khoá ngắn nhất."""

KEY_MAX_CHARS = 500
"""Khoá dài nhất."""

ENCRYPTED_MAX_CHARS = 500
"""Bản mã hoá dài nhất mà cột lưu khoá chứa được."""

MASK_VISIBLE = 4
"""Số ký tự đầu và cuối của khoá được hiện trong bản che."""

MASK_DOTS = "••••••••••••"
"""Phần giữa của bản che."""

TEST_TEXT = "Kiểm tra khoá dịch vụ mô hình ngôn ngữ"
"""Chữ ngắn nhúng thử khi kiểm khoá."""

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
        masked = mask_key(decrypt_text(config.encrypted_key, context.settings.aes_key))
    except DecryptionError:
        masked = MASK_DOTS
    return AiKeyConfig(mode=KeySource.TENANT_KEY, masked_key=masked, updated_at=config.updated_at)


def save_key(
    context: AppContext, tenant: TenantRuntime, profile: AccessProfile, raw_key: str, ip_address: str | None
) -> AiKeyConfig:
    """Lưu khoá riêng: kiểm dạng, mã hoá, gửi org-service cất, xoá bản đệm, ghi nhật ký "đặt" hay "đổi" khoá.

    Raises:
        AppError: 400 khoá ngoài 20–500 ký tự, có khoảng trắng, hoặc bản mã hoá quá cột lưu.
    """
    api_key = raw_key.strip()
    _check_key_format(api_key)
    encrypted = encrypt_text(api_key, context.settings.aes_key)
    if len(encrypted) > ENCRYPTED_MAX_CHARS:
        raise bad_request([FieldProblem(API_KEY_FIELD, "key_too_long", {"max": _longest_storable_key()})])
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
    started = time.monotonic()
    try:
        embedder.embed_query(TEST_TEXT)
    except LlmTemporaryError as error:
        _log_test(context, tenant, profile, embedder.model_id, started, "TIMEOUT" if error.timed_out else "FAILED")
        raise AppError(503, "MSG-57") from error
    except LlmPermanentError:
        _log_test(context, tenant, profile, embedder.model_id, started, "FAILED")
        if not typed:
            context.audit.key_rejected_on_test(tenant.tenant_code, profile.user_id, ip_address)
        return AiKeyTestResult(valid=False, latency_ms=None)
    latency_ms = _log_test(context, tenant, profile, embedder.model_id, started, "SUCCESS")
    return AiKeyTestResult(valid=True, latency_ms=latency_ms)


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
    latency_ms = int((time.monotonic() - started) * 1000)
    with context.pools.connection(tenant) as connection:
        usage_logs.log_key_test(connection, model, profile.user_id, latency_ms, result)
    return latency_ms


def _check_key_format(api_key: str) -> None:
    if any(character.isspace() for character in api_key):
        raise bad_request([FieldProblem(API_KEY_FIELD, "no_spaces")])
    if len(api_key) < KEY_MIN_CHARS:
        raise bad_request([FieldProblem(API_KEY_FIELD, "min_length", {"min": KEY_MIN_CHARS})])
    if len(api_key) > KEY_MAX_CHARS:
        raise bad_request([FieldProblem(API_KEY_FIELD, "max_length", {"max": KEY_MAX_CHARS})])


def _longest_storable_key() -> int:
    """Khoá dài nhất (ký tự một byte) mà bản mã hoá còn vừa cột lưu: 4 ký tự base64 chứa 3 byte, trừ nonce và thẻ."""
    return ENCRYPTED_MAX_CHARS // 4 * 3 - NONCE_BYTES - TAG_BYTES


def _platform_config() -> AiKeyConfig:
    return AiKeyConfig(mode=KeySource.PLATFORM_KEY, masked_key=None, updated_at=None)
