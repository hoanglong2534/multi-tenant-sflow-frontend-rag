"""Cấu hình riêng của công cụ dev: tài khoản quản trị CSDL dev, mật khẩu CSDL của các doanh nghiệp mẫu.

Tách khỏi `sflow_rag.config` vì ảnh chạy thật không bao giờ cần các giá trị này.
"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class DevSettings(BaseSettings):
    """Giá trị cho máy phát triển, đọc từ biến môi trường hoặc tệp `.env`; mặc định khớp `docker-compose.dev.yml`."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    dev_pg_host: str = Field(default="localhost", description="Máy chủ PostgreSQL dev")
    dev_pg_port: int = Field(default=55432, description="Cổng PostgreSQL dev trên máy")
    dev_pg_admin_user: str = Field(default="postgres", description="Tài khoản quản trị của CSDL dev")
    dev_pg_admin_password: str = Field(default="sflow_dev_admin", description="Mật khẩu quản trị của CSDL dev")
    dev_tenant_db_password_prefix: str = Field(
        default="SflowDev2026", description="Mật khẩu CSDL của doanh nghiệp mẫu = tiền tố này + `-<mã>`"
    )

    def tenant_db_password(self, tenant_code: str) -> str:
        """Mật khẩu tài khoản CSDL của một doanh nghiệp mẫu — dựng CSDL và BE giả lập dùng cùng giá trị."""
        return f"{self.dev_tenant_db_password_prefix}-{tenant_code}"

    def admin_conninfo(self, db_name: str = "postgres") -> str:
        """Chuỗi kết nối bằng tài khoản quản trị tới một CSDL."""
        return (
            f"host={self.dev_pg_host} port={self.dev_pg_port} dbname={db_name} "
            f"user={self.dev_pg_admin_user} password={self.dev_pg_admin_password}"
        )


@lru_cache(maxsize=1)
def get_dev_settings() -> DevSettings:
    """Cấu hình dev dùng chung, đọc một lần."""
    return DevSettings()
