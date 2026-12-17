"""Cấu hình chung của kiểm thử: biến môi trường giả, tham số chọn đích cho bộ kiểm hợp đồng, tệp tài liệu mẫu của trợ
lý sinh một lần cho cả phiên, máy chủ CSDL dùng chung cho mọi thư mục kiểm thử.

Biến môi trường đặt ngay khi pytest nạp tệp này — trước khi nạp mã của rag-service — để kiểm thử không phụ thuộc
tệp `.env` trên máy. Hai khoá dưới là khoá của bộ số kiểm dùng chung với service Java.
"""

import os
from collections.abc import Iterator
from pathlib import Path

import pytest

TEST_JWT_KEY_BASE64 = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8="
TEST_AES_KEY_BASE64 = "ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8="
TEST_INTERNAL_TOKEN = "test-internal-token"

TEST_ENVIRONMENT = {
    "APP_ENV": "dev",
    "SFLOW_BE_BASE_URL": "http://be-stub.test",
    "SFLOW_URL_PLATFORM": "",
    "SFLOW_URL_ORG": "",
    "SFLOW_URL_TICKET": "",
    "SFLOW_JWT_SECRET_BASE64": TEST_JWT_KEY_BASE64,
    "SFLOW_APP_AES_KEY_BASE64": TEST_AES_KEY_BASE64,
    "SFLOW_INTERNAL_TOKEN": TEST_INTERNAL_TOKEN,
    "LLM_PROVIDER": "fake",
    "GEMINI_API_KEY": "",
}
"""Biến môi trường của kiểm thử — luôn dùng bộ mô hình giả, kể cả khi tệp `.env` trên máy đã có khoá Gemini."""

os.environ.update(TEST_ENVIRONMENT)

# Máy chủ CSDL khai một lần ở đây cho mọi thư mục. Mỗi conftest con tự nhập lại thì pytest coi là fixture khác nhau,
# dựng nhiều máy chủ, và biến DEV_PG_* chỉ trỏ vào máy chủ dựng sau cùng — ca chạy xen giữa hai thư mục đọc nhầm CSDL.
pytest_plugins = ["tests.db_server"]


def pytest_addoption(parser: pytest.Parser) -> None:
    """Tham số chọn đích cho bộ kiểm hợp đồng; bỏ trống thì gọi BE giả lập ngay trong tiến trình."""
    parser.addoption("--platform-url", default=None, help="địa chỉ platform-service thật cần kiểm")
    parser.addoption("--org-url", default=None, help="địa chỉ org-service thật cần kiểm")
    parser.addoption("--ticket-url", default=None, help="địa chỉ ticket-service thật cần kiểm")
    parser.addoption("--internal-token", default=None, help="mã xác thực nội bộ của cụm thật")


@pytest.fixture(autouse=True)
def fresh_settings() -> Iterator[None]:
    """Đọc lại cấu hình ở mỗi ca, để ca đổi biến môi trường không ảnh hưởng ca sau."""
    from dev.dev_config import get_dev_settings
    from sflow_rag.config import get_settings

    get_settings.cache_clear()
    get_dev_settings.cache_clear()
    yield
    get_settings.cache_clear()
    get_dev_settings.cache_clear()


BuiltFiles = dict[tuple[str, str], Path]
"""Tệp tài liệu mẫu đã sinh theo (mã doanh nghiệp, khoá tài liệu)."""


@pytest.fixture(scope="session")
def built_files(tmp_path_factory: pytest.TempPathFactory) -> BuiltFiles:
    """Sinh mọi tệp tài liệu mẫu (khoảng 5 giây) vào thư mục tạm, dùng chung cho mọi tệp kiểm thử."""
    from tests.fixtures.rag.build_fixtures import build_all  # nạp lười: chỉ ca dùng tệp mẫu mới cần reportlab

    return build_all(tmp_path_factory.mktemp("rag-fixtures"))
