"""Fixture dùng chung của kiểm thử đơn vị: tệp tài liệu mẫu của trợ lý, sinh một lần cho cả phiên kiểm thử."""

from pathlib import Path

import pytest

from tests.fixtures.rag.build_fixtures import build_all

BuiltFiles = dict[tuple[str, str], Path]
"""Tệp đã sinh theo (mã doanh nghiệp, khoá tài liệu)."""


@pytest.fixture(scope="session")
def built_files(tmp_path_factory: pytest.TempPathFactory) -> BuiltFiles:
    """Sinh mọi tệp tài liệu mẫu (khoảng 5 giây) vào thư mục tạm, dùng chung cho mọi tệp kiểm thử."""
    return build_all(tmp_path_factory.mktemp("rag-fixtures"))
