"""Ghi nhật ký hoạt động của doanh nghiệp về khoá mô hình riêng (đổi khoá, khoá bị từ chối) qua org-service.

Ghi sau khi thao tác đã xong; org-service lỗi thì chỉ ghi cảnh báo vào nhật ký kỹ thuật, không làm hỏng thao tác của
người dùng (khác tài liệu module: ghi cùng giao dịch — rag-service không có giao dịch chung với org-service). Khoá
riêng bị từ chối lúc hỏi đáp hay lúc đánh chỉ mục chỉ ghi một dòng mỗi 10 phút cho một doanh nghiệp, để một khoá hỏng
không làm ngập nhật ký.
"""

import logging

from sflow_rag.clients.org_client import OrgClient
from sflow_rag.clients.schemas import AuditLogEntry
from sflow_rag.common.cache import Cache

logger = logging.getLogger(__name__)

TENANT_SETTINGS = "TENANT_SETTINGS"
"""Loại đối tượng của nhật ký khoá riêng — dòng cấu hình của doanh nghiệp."""

SETTINGS_ROW_ID = "1"
"""Khoá dòng cấu hình — mỗi doanh nghiệp chỉ có một dòng."""

KEY_CHANGE = "LLM_KEY_CHANGE"
"""Loại thao tác: đặt, đổi, gỡ khoá riêng."""

KEY_INVALID = "LLM_KEY_INVALID"
"""Loại thao tác: dịch vụ mô hình từ chối khoá riêng."""

INVALID_REPORT_PAUSE_SECONDS = 600
"""Khoá riêng bị từ chối khi đang phục vụ chỉ ghi nhật ký một lần trong chừng này giây."""


def invalid_report_cache_key(tenant_code: str) -> str:
    """Khoá đệm đánh dấu "vừa ghi nhật ký khoá hỏng" của một doanh nghiệp."""
    return f"llm-key-invalid:{tenant_code}"


class AuditWriter:
    """Ghi nhật ký hoạt động về khoá riêng."""

    def __init__(self, org: OrgClient, cache: Cache) -> None:
        self._org = org
        self._cache = cache

    def key_changed(self, tenant_code: str, actor_user_id: int, detail: str, ip_address: str | None) -> None:
        """Người quản trị đặt, đổi hoặc gỡ khoá riêng."""
        entry = AuditLogEntry(
            actor_user_id=actor_user_id,
            action=KEY_CHANGE,
            target_type=TENANT_SETTINGS,
            target_id=SETTINGS_ROW_ID,
            detail=detail,
            ip_address=ip_address,
        )
        self._write(tenant_code, entry)

    def key_rejected_on_test(self, tenant_code: str, actor_user_id: int, ip_address: str | None) -> None:
        """Người quản trị thử khoá đang lưu và dịch vụ từ chối — luôn ghi."""
        detail = "Khoá riêng đang lưu bị dịch vụ mô hình ngôn ngữ từ chối khi kiểm thử"
        self._write(tenant_code, _invalid_entry(actor_user_id, detail, ip_address))

    def key_rejected_in_use(self, tenant_code: str, detail: str) -> None:
        """Dịch vụ từ chối khoá riêng khi đang trả lời câu hỏi hay đánh chỉ mục — hệ thống tự phát hiện, không có
        người thao tác. Mỗi doanh nghiệp ghi tối đa một dòng mỗi 10 phút."""
        marker = invalid_report_cache_key(tenant_code)
        if self._cache.get(marker) is not None:
            return
        self._cache.set(marker, "1", INVALID_REPORT_PAUSE_SECONDS)
        self._write(tenant_code, _invalid_entry(None, detail, None))

    def _write(self, tenant_code: str, entry: AuditLogEntry) -> None:
        try:
            self._org.write_audit_log(tenant_code, entry)
        except Exception as error:
            # Nhật ký là ghi chép sau thao tác; thao tác đã xong nên chỉ cảnh báo để người vận hành ghi bù
            logger.warning("Không ghi được nhật ký %s của doanh nghiệp %s: %s", entry.action, tenant_code, error)


def _invalid_entry(actor_user_id: int | None, detail: str, ip_address: str | None) -> AuditLogEntry:
    return AuditLogEntry(
        actor_user_id=actor_user_id,
        action=KEY_INVALID,
        target_type=TENANT_SETTINGS,
        target_id=SETTINGS_ROW_ID,
        detail=detail,
        ip_address=ip_address,
    )
