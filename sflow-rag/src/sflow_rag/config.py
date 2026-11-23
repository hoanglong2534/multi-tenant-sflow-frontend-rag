"""Cấu hình của rag-service, đọc từ biến môi trường (và tệp `.env` khi chạy trên máy).

Đây là chỗ DUY NHẤT trong `sflow_rag` được đọc địa chỉ service khác và bí mật. Nối BE thật chỉ cần đổi
biến `SFLOW_URL_*`, không sửa mã.
"""

import base64
import binascii
from enum import StrEnum
from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

JWT_KEY_MIN_BYTES = 32
"""Khoá ký HS256 phải dài ít nhất 32 byte — cùng yêu cầu với auth-service."""

AES_KEY_BYTES = 32
"""Khoá AES-256 dài đúng 32 byte."""

GEMINI_KEY_PLACEHOLDERS = frozenset(
    {"YOUR_ACTUAL_GEMINI_KEY", "REPLACE_WITH_GEMINI_API_KEY", "REPLACE_WITH_PLATFORM_GEMINI_API_KEY"}
)
"""Chuỗi giữ chỗ trong tệp mẫu và Secret mẫu (kể cả tệp mẫu Secret của repo backend) — coi như chưa có khoá, không gửi
tới Gemini."""


class BackendService(StrEnum):
    """Ba service Java mà rag-service gọi tới."""

    PLATFORM = "platform"
    ORG = "org"
    TICKET = "ticket"


class LlmProvider(StrEnum):
    """Nơi gọi mô hình: Gemini thật, hoặc bộ giả tất định (không gọi mạng) cho máy phát triển chưa có khoá."""

    GEMINI = "gemini"
    FAKE = "fake"


DEFAULT_MIN_SIMILARITY: dict[LlmProvider, float] = {
    LlmProvider.GEMINI: 0.75,
    LlmProvider.FAKE: 0.05,
}
"""Ngưỡng có căn cứ mặc định theo bộ mô hình khi chưa khai `RETRIEVAL_MIN_SIMILARITY`. Số của Gemini chọn bằng bộ câu
hỏi vàng (`gemini-embedding-2` @768, loại tác vụ ghi thành tiền tố trong nội dung — đo 21/11/2026: ở 0,75 từ chối đúng
100 % câu không căn cứ và trả lời kèm nguồn 93 % câu có đáp án; ở 0,70 chỉ từ chối đúng 88 %). Đổi mô hình nhúng hoặc
cách gửi nội dung nhúng thì phải quét lại. Số của bộ giả nghĩa là "câu hỏi và đoạn có chung ít nhất một từ"."""


class AppEnv(StrEnum):
    """Môi trường chạy: `dev` mở thêm các điểm cuối thử nghiệm, `prod` thì không."""

    DEV = "dev"
    PROD = "prod"


def decode_base64_key(raw: str, variable: str) -> bytes:
    """Giải base64 chuẩn của một khoá; báo rõ tên biến khi chuỗi không phải base64."""
    try:
        return base64.b64decode(raw, validate=True)
    except binascii.Error as error:
        raise ValueError(f"{variable} không phải chuỗi base64 hợp lệ") from error


class Settings(BaseSettings):
    """Toàn bộ cấu hình của rag-service. Tên biến môi trường là tên trường viết hoa."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: AppEnv = Field(default=AppEnv.DEV, description="Môi trường chạy")

    sflow_url_platform: str | None = Field(default=None, description="Địa chỉ platform-service")
    sflow_url_org: str | None = Field(default=None, description="Địa chỉ org-service")
    sflow_url_ticket: str | None = Field(default=None, description="Địa chỉ ticket-service")
    sflow_be_base_url: str | None = Field(
        default=None, description="Địa chỉ dùng cho mọi service chưa khai riêng — BE giả lập lúc dev"
    )

    sflow_jwt_secret_base64: SecretStr = Field(description="Khoá ký mã thông báo HS256, base64")
    sflow_app_aes_key_base64: SecretStr = Field(description="Khoá AES-256-GCM dùng chung với service Java, base64")
    sflow_internal_token: SecretStr = Field(description="Mã xác thực lời gọi nội bộ, gửi trong X-Internal-Token")

    redis_url: str = Field(default="redis://localhost:6390/0", description="Địa chỉ Redis")
    upload_dir: Path = Field(default=Path("data/uploads"), description="Thư mục gốc chứa tệp tri thức")
    gemini_api_key: SecretStr | None = Field(default=None, description="Khoá Gemini của nền tảng; trống khi chưa có")
    llm_provider: LlmProvider | None = Field(
        default=None,
        description="Nơi gọi mô hình; để trống thì có khoá Gemini dùng Gemini, chưa có khoá (chỉ ở dev) dùng bộ giả",
    )
    embedding_model: str = Field(default="gemini-embedding-2", description="Mô hình nhúng của Gemini")
    chat_model: str = Field(default="gemini-flash-lite-latest", description="Mô hình trả lời của Gemini")
    chat_thinking_level: str | None = Field(
        default=None, description="Mức suy nghĩ của mô hình trả lời: minimal, low, medium, high; trống = mặc định"
    )
    ai_daily_call_cap: int = Field(
        default=800,
        ge=1,
        description="Số lượt gọi mô hình (nhúng câu hỏi + trả lời) mỗi ngày bằng khoá nền tảng, chung mọi doanh nghiệp",
    )
    embedding_batch_size: int = Field(default=20, ge=1, le=100, description="Số đoạn nhúng trong một lần gọi")
    embedding_requests_per_minute: int = Field(
        default=90,
        ge=1,
        description=(
            "Số đoạn nhúng tối đa mỗi phút bằng khoá nền tảng, tính chung mọi bản sao — Gemini tính mỗi đoạn trong lô "
            "một lượt, gói miễn phí 100 lượt/phút"
        ),
    )

    retrieval_top_k: int = Field(default=5, ge=1, le=20, description="Số đoạn đưa cho mô hình mỗi câu hỏi")
    retrieval_candidates: int = Field(
        default=20, ge=1, le=100, description="Số ứng viên mỗi danh sách trước khi cắt còn RETRIEVAL_TOP_K"
    )
    retrieval_min_similarity: float | None = Field(
        default=None,
        ge=-1,
        le=1,
        description="Ngưỡng có căn cứ (độ giống cô-sin của đoạn gần nhất); để trống thì lấy mặc định theo bộ mô hình",
    )
    retrieval_hybrid: bool = Field(default=False, description="Tìm kết hợp từ khoá với tìm theo nghĩa")

    tenant_pool_max_size: int = Field(default=2, ge=1, le=10, description="Số kết nối tối đa mỗi tenant")
    tenant_pool_idle_seconds: int = Field(default=1800, ge=60, description="Đóng bể của tenant sau chừng này giây rảnh")

    @field_validator("sflow_url_platform", "sflow_url_org", "sflow_url_ticket", "sflow_be_base_url")
    @classmethod
    def strip_trailing_slash(cls, value: str | None) -> str | None:
        """Bỏ dấu `/` cuối để ghép đường dẫn không bị `//`; chuỗi rỗng coi như chưa khai."""
        if value is None or value.strip() == "":
            return None
        return value.strip().rstrip("/")

    @field_validator("llm_provider", "retrieval_min_similarity", mode="before")
    @classmethod
    def empty_provider_is_unset(cls, value: object) -> object:
        """Biến để trống trong tệp `.env` (`LLM_PROVIDER=`, `RETRIEVAL_MIN_SIMILARITY=`) nghĩa là chưa khai."""
        if isinstance(value, str) and value.strip() == "":
            return None
        return value

    @model_validator(mode="after")
    def check_required_values(self) -> "Settings":
        """Dừng ngay lúc khởi động nếu thiếu địa chỉ service hay khoá sai độ dài — đỡ lỗi khó hiểu lúc chạy."""
        for service in BackendService:
            self.service_url(service)
        jwt_key = decode_base64_key(self.sflow_jwt_secret_base64.get_secret_value(), "SFLOW_JWT_SECRET_BASE64")
        if len(jwt_key) < JWT_KEY_MIN_BYTES:
            raise ValueError(f"SFLOW_JWT_SECRET_BASE64 phải ít nhất {JWT_KEY_MIN_BYTES} byte, đang có {len(jwt_key)}")
        aes_key = decode_base64_key(self.sflow_app_aes_key_base64.get_secret_value(), "SFLOW_APP_AES_KEY_BASE64")
        if len(aes_key) != AES_KEY_BYTES:
            raise ValueError(f"SFLOW_APP_AES_KEY_BASE64 phải đúng {AES_KEY_BYTES} byte, đang có {len(aes_key)}")
        if self.sflow_internal_token.get_secret_value().strip() == "":
            raise ValueError("SFLOW_INTERNAL_TOKEN không được để trống")
        self.resolved_llm_provider()
        return self

    def resolved_llm_provider(self) -> LlmProvider:
        """Nơi gọi mô hình sau khi xét khoá: khai rõ thì theo khai báo; để trống thì có khoá dùng Gemini, chưa có khoá
        thì dùng bộ giả — chỉ được ở dev, chạy thật thiếu khoá là dừng ngay lúc khởi động."""
        gemini_key = self.gemini_api_key.get_secret_value().strip() if self.gemini_api_key is not None else ""
        has_key = gemini_key != "" and gemini_key not in GEMINI_KEY_PLACEHOLDERS
        provider = self.llm_provider or (LlmProvider.GEMINI if has_key else LlmProvider.FAKE)
        if provider is LlmProvider.GEMINI and not has_key:
            raise ValueError("LLM_PROVIDER=gemini cần GEMINI_API_KEY")
        if provider is LlmProvider.FAKE and self.app_env is not AppEnv.DEV:
            raise ValueError("Bộ mô hình giả chỉ dùng ở APP_ENV=dev — đặt GEMINI_API_KEY cho môi trường chạy thật")
        return provider

    def resolved_min_similarity(self) -> float:
        """Ngưỡng có căn cứ: khai rõ thì theo khai báo, không thì mặc định của bộ mô hình đang dùng."""
        if self.retrieval_min_similarity is not None:
            return self.retrieval_min_similarity
        return DEFAULT_MIN_SIMILARITY[self.resolved_llm_provider()]

    def service_url(self, service: BackendService) -> str:
        """Địa chỉ của một service: biến riêng `SFLOW_URL_<TÊN>` nếu có, không thì `SFLOW_BE_BASE_URL`."""
        own_urls = {
            BackendService.PLATFORM: self.sflow_url_platform,
            BackendService.ORG: self.sflow_url_org,
            BackendService.TICKET: self.sflow_url_ticket,
        }
        url = own_urls[service] or self.sflow_be_base_url
        if url is None:
            raise ValueError(
                f"Thiếu địa chỉ {service.value}-service: đặt SFLOW_URL_{service.name} hoặc SFLOW_BE_BASE_URL"
            )
        return url

    @property
    def jwt_key(self) -> bytes:
        """Khoá ký mã thông báo đã giải base64."""
        return decode_base64_key(self.sflow_jwt_secret_base64.get_secret_value(), "SFLOW_JWT_SECRET_BASE64")

    @property
    def aes_key(self) -> bytes:
        """Khoá AES-256 đã giải base64."""
        return decode_base64_key(self.sflow_app_aes_key_base64.get_secret_value(), "SFLOW_APP_AES_KEY_BASE64")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Cấu hình dùng chung cả tiến trình, đọc một lần. Kiểm thử gọi `get_settings.cache_clear()` khi đổi biến."""
    return Settings()
