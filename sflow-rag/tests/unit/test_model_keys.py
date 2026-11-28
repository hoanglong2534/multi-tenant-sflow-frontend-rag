"""Bộ chọn khoá mô hình (khoá nền tảng hay khoá riêng, đệm bản mã hoá, dựng mô hình theo khoá), bộ ghi nhật ký hoạt
động về khoá riêng, bộ đọc mức dùng có đệm và bộ giả từ chối khoá sai — không cần CSDL hay mạng."""

from datetime import UTC, datetime
from typing import Any, cast

import pytest

from sflow_rag.clients.org_client import OrgClient
from sflow_rag.clients.platform_client import PlatformClient
from sflow_rag.clients.schemas import AuditLogCreated, AuditLogEntry, LlmKeyConfig, TenantUsage
from sflow_rag.common.cache import MemoryCache
from sflow_rag.knowledge.ai_key import mask_key
from sflow_rag.llm.embedding import LlmPermanentError
from sflow_rag.llm.fake import FakeChatProvider, FakeEmbeddingProvider, fake_key_accepted
from sflow_rag.llm.keys import MAX_KEYED_MODELS, KeySource, ModelKeys, ModelPair
from sflow_rag.security.audit import AuditWriter
from sflow_rag.security.crypto import encrypt_text
from sflow_rag.tenancy.usage import UsageReader

AES_KEY = bytes(range(32))
TENANT_KEY = "AIzaKhoaRiengDeKiemThu000000000000000"


class _Org:
    """org-service giả: trả khoá đã đặt, đếm số lần đọc, ghi nhật ký vào danh sách (hoặc báo lỗi khi được bảo)."""

    def __init__(self, encrypted: str | None = None) -> None:
        self.encrypted = encrypted
        self.reads = 0
        self.logs: list[AuditLogEntry] = []
        self.fail_logs = False

    def get_llm_key(self, _tenant_code: str) -> LlmKeyConfig:
        self.reads += 1
        updated = datetime(2026, 10, 20, tzinfo=UTC) if self.encrypted else None
        return LlmKeyConfig(encrypted_key=self.encrypted, updated_at=updated)

    def write_audit_log(self, _tenant_code: str, entry: AuditLogEntry) -> AuditLogCreated:
        if self.fail_logs:
            raise RuntimeError("org-service không trả lời")
        self.logs.append(entry)
        return AuditLogCreated(id=len(self.logs))


class _Builder:
    """Cách dựng bộ mô hình theo khoá — ghi lại các khoá đã dựng."""

    def __init__(self) -> None:
        self.built: list[str] = []

    def __call__(self, api_key: str) -> ModelPair:
        self.built.append(api_key)
        return ModelPair(FakeEmbeddingProvider(), FakeChatProvider())


PLATFORM = ModelPair(FakeEmbeddingProvider(), FakeChatProvider())


def _keys(org: _Org, builder: _Builder | None = None) -> ModelKeys:
    return ModelKeys(cast(OrgClient, org), MemoryCache(), AES_KEY, PLATFORM, builder or _Builder())


def test_khong_co_khoa_rieng_dung_mo_hinh_nen_tang() -> None:
    """Doanh nghiệp không có khoá riêng → bộ mô hình của nền tảng, nguồn khoá nền tảng."""
    models = _keys(_Org()).resolve("minhlong")
    assert models.key_source is KeySource.PLATFORM_KEY
    assert (models.embedder, models.chat_model) == (PLATFORM.embedder, PLATFORM.chat_model)
    assert not models.uses_tenant_key


def test_khoa_rieng_duoc_giai_ma_va_dung_lai_bo_mo_hinh() -> None:
    """Có khoá riêng → giải mã, dựng bộ mô hình bằng khoá đó một lần; lần sau dùng lại, bản mã hoá đọc từ đệm."""
    org = _Org(encrypt_text(TENANT_KEY, AES_KEY))
    builder = _Builder()
    keys = _keys(org, builder)
    first = keys.resolve("minhlong")
    second = keys.resolve("minhlong")
    assert first.key_source is KeySource.TENANT_KEY
    assert first.embedder is second.embedder
    assert builder.built == [TENANT_KEY]
    assert org.reads == 1


def test_xoa_dem_thi_doc_lai_khoa_moi() -> None:
    """Sau khi lưu / gỡ khoá, xoá đệm → lần sau đọc lại org-service và thấy thay đổi ngay."""
    org = _Org(encrypt_text(TENANT_KEY, AES_KEY))
    keys = _keys(org)
    assert keys.key_source("minhlong") is KeySource.TENANT_KEY
    org.encrypted = None
    assert keys.key_source("minhlong") is KeySource.TENANT_KEY
    keys.forget("minhlong")
    assert keys.key_source("minhlong") is KeySource.PLATFORM_KEY


def test_khoa_luu_khong_giai_ma_duoc_coi_nhu_khoa_hong() -> None:
    """Bản mã hoá hỏng (hay khoá AES đã đổi) → lỗi vĩnh viễn, không lùi về khoá nền tảng."""
    keys = _keys(_Org(encrypt_text(TENANT_KEY, bytes(32))))
    with pytest.raises(LlmPermanentError):
        keys.resolve("minhlong")


def test_bo_mo_hinh_giu_san_co_gioi_han_va_khoa_thu_khong_giu() -> None:
    """Quá số bộ mô hình giữ sẵn thì bỏ bộ cũ nhất; khoá chỉ đem thử không được giữ lại."""
    builder = _Builder()
    keys = _keys(_Org(), builder)
    oldest = keys.models_for_key("AIza-khoa-0")
    for number in range(1, MAX_KEYED_MODELS + 1):
        keys.models_for_key(f"AIza-khoa-{number}")
    assert keys.models_for_key("AIza-khoa-0") is not oldest
    count = len(builder.built)
    keys.build_unsaved("AIza-khoa-thu")
    keys.build_unsaved("AIza-khoa-thu")
    assert len(builder.built) == count + 2


def test_ban_che_khoa_chi_hien_bon_ky_tu_dau_cuoi() -> None:
    """Bản che: 4 ký tự đầu, 12 chấm, 4 ký tự cuối."""
    assert mask_key(TENANT_KEY) == "AIza••••••••••••0000"


def test_bo_gia_tu_choi_khoa_khong_bat_dau_bang_aiza() -> None:
    """Bộ giả coi khoá `AIza…` là hợp lệ; bộ dựng từ khoá bị từ chối báo lỗi vĩnh viễn ở mọi lần gọi."""
    assert fake_key_accepted(TENANT_KEY)
    assert not fake_key_accepted("sk-khoa-khac")
    with pytest.raises(LlmPermanentError):
        FakeEmbeddingProvider(rejected=True).embed_query("câu hỏi")
    with pytest.raises(LlmPermanentError):
        FakeChatProvider(rejected=True).answer("", [], "Câu hỏi: gì?")


def test_nhat_ky_khoa_bi_tu_choi_chi_ghi_mot_lan_moi_muoi_phut() -> None:
    """Khoá bị từ chối khi đang phục vụ: dòng đầu ghi, các lần sau trong 10 phút bỏ qua; không người thao tác."""
    org = _Org()
    writer = AuditWriter(cast(OrgClient, org), MemoryCache())
    for _ in range(3):
        writer.key_rejected_in_use("minhlong", "khoá bị từ chối")
    writer.key_rejected_in_use("daiviet", "khoá bị từ chối")
    assert [(entry.action, entry.actor_user_id) for entry in org.logs] == [("LLM_KEY_INVALID", None)] * 2


def test_ghi_nhat_ky_loi_khong_lam_hong_thao_tac(caplog: pytest.LogCaptureFixture) -> None:
    """org-service lỗi khi ghi nhật ký → chỉ ghi cảnh báo, không ném lỗi ra thao tác đã xong."""
    org = _Org()
    org.fail_logs = True
    AuditWriter(cast(OrgClient, org), MemoryCache()).key_changed("minhlong", 1, "Đặt khoá riêng", None)
    assert "Không ghi được nhật ký LLM_KEY_CHANGE" in caplog.text


class _Platform:
    def __init__(self) -> None:
        self.reads: list[Any] = []

    def get_usage(self, _tenant_code: str, month: str | None = None) -> TenantUsage:
        self.reads.append(month)
        return TenantUsage(month="2026-11", has_data=True, ai_call_count=len(self.reads), knowledge_chunk_count=0,
                           months=["2026-11"])  # fmt: skip


def test_muc_dung_thang_hien_tai_duoc_dem_va_xoa_dem_khi_giu_cho() -> None:
    """Tháng hiện tại đọc platform-service một lần rồi dùng bản đệm; xoá đệm thì đọc lại; tháng khác không đệm."""
    platform = _Platform()
    reader = UsageReader(cast(PlatformClient, platform), MemoryCache())
    assert reader.current("minhlong").ai_call_count == reader.current("minhlong").ai_call_count == 1
    reader.forget("minhlong")
    assert reader.current("minhlong").ai_call_count == 2
    reader.of_month("minhlong", "2026-09")
    reader.of_month("minhlong", "2026-09")
    assert platform.reads == [None, None, "2026-09", "2026-09"]
