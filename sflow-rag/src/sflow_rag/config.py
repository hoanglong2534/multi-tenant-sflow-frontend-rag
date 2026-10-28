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


class BackendService(StrEnum):
    """Ba service Java mà rag-service gọi tới."""

    PLATFORM = "platform"
    ORG = "org"
    TICKET = "ticket"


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

    tenant_pool_max_size: int = Field(default=2, ge=1, le=10, description="Số kết nối tối đa mỗi tenant")
    tenant_pool_idle_seconds: int = Field(default=1800, ge=60, description="Đóng bể của tenant sau chừng này giây rảnh")

    @field_validator("sflow_url_platform", "sflow_url_org", "sflow_url_ticket", "sflow_be_base_url")
    @classmethod
    def strip_trailing_slash(cls, value: str | None) -> str | None:
        """Bỏ dấu `/` cuối để ghép đường dẫn không bị `//`; chuỗi rỗng coi như chưa khai."""
        if value is None or value.strip() == "":
            return None
        return value.strip().rstrip("/")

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
        return self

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
