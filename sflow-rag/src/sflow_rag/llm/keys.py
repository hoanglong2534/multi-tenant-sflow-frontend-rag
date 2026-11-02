"""Chọn khoá gọi mô hình cho một doanh nghiệp: có khoá riêng thì dùng khoá riêng cho cả nhúng lẫn trả lời, không thì
dùng khoá của nền tảng.

Khoá riêng nằm ở org-service dạng đã mã hoá; bản mã hoá được đệm 30 giây trên Redis (`rag:llm-key:<mã>`) và xoá ngay
khi lưu hay gỡ khoá. Khoá riêng hỏng (dịch vụ từ chối, không giải mã được) thì báo lỗi — không bao giờ lùi về khoá nền
tảng, để doanh nghiệp không âm thầm tiêu hạn mức của gói.
"""

import hashlib
import threading
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from enum import StrEnum

from sflow_rag.clients.org_client import OrgClient
from sflow_rag.clients.schemas import LlmKeyConfig
from sflow_rag.common.cache import Cache
from sflow_rag.llm.chat import ChatProvider
from sflow_rag.llm.embedding import EmbeddingProvider, LlmPermanentError
from sflow_rag.security.crypto import DecryptionError, decrypt_text

KEY_CONFIG_TTL_SECONDS = 30
"""Thời hạn đệm bản mã hoá của khoá riêng."""

MAX_KEYED_MODELS = 32
"""Số bộ mô hình dựng theo khoá riêng giữ sẵn trong bộ nhớ — mỗi bộ giữ một kết nối HTTP tới dịch vụ."""


class KeySource(StrEnum):
    """Nguồn khoá dùng cho một lượt gọi mô hình."""

    PLATFORM_KEY = "PLATFORM_KEY"
    TENANT_KEY = "TENANT_KEY"


@dataclass(frozen=True)
class ModelPair:
    """Bộ nhúng và mô hình trả lời dựng bằng cùng một khoá."""

    embedder: EmbeddingProvider
    chat_model: ChatProvider


@dataclass(frozen=True)
class ModelSet:
    """Mô hình doanh nghiệp đang dùng và nguồn khoá của chúng."""

    key_source: KeySource
    embedder: EmbeddingProvider
    chat_model: ChatProvider

    @property
    def uses_tenant_key(self) -> bool:
        """Đang dùng khoá riêng — lượt gọi không tính vào hạn mức của gói, không qua trần ngày của nền tảng."""
        return self.key_source is KeySource.TENANT_KEY


def key_config_cache_key(tenant_code: str) -> str:
    """Khoá đệm bản mã hoá của khoá riêng."""
    return f"llm-key:{tenant_code}"


def fingerprint(api_key: str) -> str:
    """Dấu băm của khoá — dùng làm khoá tra bộ mô hình đã dựng, để không giữ khoá rõ làm khoá từ điển."""
    return hashlib.sha256(api_key.encode("utf-8")).hexdigest()


class ModelKeys:
    """Đọc khoá riêng của doanh nghiệp và trả bộ mô hình tương ứng. Dùng chung cả tiến trình, an toàn đa luồng."""

    def __init__(
        self,
        org: OrgClient,
        cache: Cache,
        aes_key: bytes,
        platform: ModelPair,
        build_for_key: Callable[[str], ModelPair],
    ) -> None:
        """`platform` là bộ mô hình dùng khoá của nền tảng; `build_for_key` dựng bộ mô hình từ một khoá rõ."""
        self._org = org
        self._cache = cache
        self._aes_key = aes_key
        self._platform = platform
        self._build_for_key = build_for_key
        self._keyed: OrderedDict[str, ModelPair] = OrderedDict()
        self._lock = threading.Lock()

    def config(self, tenant_code: str) -> LlmKeyConfig:
        """Khoá riêng đã mã hoá của doanh nghiệp, ưu tiên bản đệm; `encrypted_key` rỗng khi dùng khoá nền tảng."""
        key = key_config_cache_key(tenant_code)
        cached = self._cache.get(key)
        if cached is not None:
            return LlmKeyConfig.model_validate_json(cached)
        config = self._org.get_llm_key(tenant_code)
        self._cache.set(key, config.model_dump_json(by_alias=True), KEY_CONFIG_TTL_SECONDS)
        return config

    def forget(self, tenant_code: str) -> None:
        """Xoá bản đệm — gọi ngay sau khi lưu hay gỡ khoá riêng để thay đổi có hiệu lực từ yêu cầu kế tiếp."""
        self._cache.delete(key_config_cache_key(tenant_code))

    def key_source(self, tenant_code: str) -> KeySource:
        """Doanh nghiệp đang dùng khoá riêng hay khoá của nền tảng."""
        if self.config(tenant_code).encrypted_key is None:
            return KeySource.PLATFORM_KEY
        return KeySource.TENANT_KEY

    def resolve(self, tenant_code: str) -> ModelSet:
        """Bộ mô hình doanh nghiệp đang dùng.

        Raises:
            LlmPermanentError: khoá riêng đã lưu không giải mã được — coi như khoá hỏng.
        """
        encrypted = self.config(tenant_code).encrypted_key
        if encrypted is None:
            return ModelSet(KeySource.PLATFORM_KEY, self._platform.embedder, self._platform.chat_model)
        pair = self.models_for_key(self.decrypt(encrypted))
        return ModelSet(KeySource.TENANT_KEY, pair.embedder, pair.chat_model)

    def decrypt(self, encrypted: str) -> str:
        """Khoá rõ từ bản mã hoá.

        Raises:
            LlmPermanentError: không giải mã được (chuỗi hỏng hoặc khoá AES của cụm đã đổi).
        """
        try:
            return decrypt_text(encrypted, self._aes_key)
        except DecryptionError as error:
            raise LlmPermanentError("khoá riêng đã lưu không giải mã được") from error

    def models_for_key(self, api_key: str) -> ModelPair:
        """Bộ mô hình dựng bằng một khoá, giữ sẵn để lần sau dùng lại; quá số bộ giữ sẵn thì bỏ bộ ít dùng nhất."""
        name = fingerprint(api_key)
        with self._lock:
            pair = self._keyed.get(name)
            if pair is not None:
                self._keyed.move_to_end(name)
                return pair
        built = self._build_for_key(api_key)
        with self._lock:
            self._keyed[name] = built
            self._keyed.move_to_end(name)
            while len(self._keyed) > MAX_KEYED_MODELS:
                self._keyed.popitem(last=False)
        return built

    def build_unsaved(self, api_key: str) -> ModelPair:
        """Bộ mô hình dựng tạm cho một khoá chưa lưu (thử khoá) — không giữ lại."""
        return self._build_for_key(api_key)
