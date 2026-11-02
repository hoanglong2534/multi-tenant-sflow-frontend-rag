"""Kiểu `EvalEnv` — mọi thứ một phép đo của bộ đánh giá cần; tách riêng để các tệp đo và conftest cùng nhập."""

from dataclasses import dataclass

from fastapi.testclient import TestClient

from sflow_rag.context import AppContext
from tests.db_server import DbServer
from tests.knowledge_library import Library


@dataclass
class EvalEnv:
    """Mọi thứ một phép đo cần."""

    context: AppContext
    client: TestClient
    library: Library
    db_server: DbServer
    embedder_name: str
    index_seconds: float
    """Thời gian nạp và đánh chỉ mục cả kho hư cấu, giây (gồm nạp mô hình nếu có)."""
