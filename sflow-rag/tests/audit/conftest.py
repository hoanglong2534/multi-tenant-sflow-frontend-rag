"""Fixture của bộ kiểm rà soát: CSDL kiểm thử dùng một lần, rag-service nối BE giả lập trong tiến trình, kho tệp ở thư
mục tạm, bộ nhúng giả đếm số lần gọi; kèm hàm gọi điểm cuối, tải tệp lên, đọc CSDL bằng kết nối riêng."""

import json
from collections.abc import Callable, Iterator
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from dev.be_stub import app as stub_app
from sflow_rag.context import AppContext
from sflow_rag.llm.fake import FakeChatProvider, FakeEmbeddingProvider
from sflow_rag.llm.keys import ModelSet
from sflow_rag.main import create_app
from sflow_rag.storage.file_store import FileStore
from tests.db_server import DbServer, db_server
from tests.support import bearer, stub_context

__all__ = ["db_server"]

DOCUMENTS = "/api/t/knowledge/documents"
TENANT = "minhlong"
ADMIN = 1
"""Quản trị Minh Long — có quyền quản lý kho."""

HR_STAFF = 6
"""Nhân viên Phòng Nhân sự (thuộc Khối Văn phòng) — chỉ được hỏi trợ lý."""

PLANNING_STAFF = 5
"""Nhân viên Phòng Kế hoạch sản xuất (thuộc Khối Sản xuất) — chỉ được hỏi trợ lý."""

OFFICE = 3
"""Khối Văn phòng của Minh Long."""

HR_ROLE = 4
"""Vai trò Nhân sự của Minh Long."""


@dataclass
class Kit:
    """Những gì một ca rà soát cần: thành phần rag-service, ứng dụng, CSDL, kho tệp, bộ nhúng giả."""

    context: AppContext
    client: TestClient
    db: DbServer
    files_root: Path
    embedder: FakeEmbeddingProvider

    def call(
        self, method: str, path: str, user: int = ADMIN, tenant: str = TENANT, **kwargs: Any
    ) -> tuple[int, dict[str, Any]]:
        """Gọi một điểm cuối bằng mã thông báo của người dùng mẫu; trả mã HTTP và thân JSON."""
        response = self.client.request(method, path, headers=bearer(tenant, user), **kwargs)
        try:
            body: dict[str, Any] = response.json()
        except ValueError:
            body = {"raw": response.text}
        return response.status_code, body

    def upload_bytes(
        self,
        file_name: str,
        content: bytes,
        meta: dict[str, object] | None = None,
        user: int = ADMIN,
        tenant: str = TENANT,
    ) -> tuple[int, dict[str, Any]]:
        """Tải một tệp lên kho; `meta` mặc định là tên "Tài liệu thử", phạm vi toàn doanh nghiệp."""
        files = {"file": (file_name, content, "application/octet-stream")}
        data = {"meta": json.dumps(meta or {"docName": "Tài liệu thử"})}
        return self.call("POST", DOCUMENTS, user, tenant, files=files, data=data)

    def upload_path(self, path: Path, meta: dict[str, object] | None = None) -> int:
        """Tải một tệp mẫu lên, bắt buộc thành công; trả khoá tài liệu."""
        status_code, body = self.upload_bytes(path.name, path.read_bytes(), meta)
        assert status_code == 202, body
        document_id: int = body["data"]["id"]
        return document_id

    def drain(self, tenant: str = TENANT) -> int:
        """Làm hết việc đánh chỉ mục đang tới lượt ngay trong ca."""
        return self.context.indexing.drain(tenant)

    def rows(self, sql: str, params: tuple[object, ...] = (), tenant: str = TENANT) -> list[Any]:
        """Đọc CSDL của doanh nghiệp bằng một kết nối riêng."""
        with psycopg.connect(self.db.tenant_conninfo(tenant, f"tenant_{tenant}")) as connection:
            return connection.execute(sql, params).fetchall()

    def execute(self, sql: str, params: tuple[object, ...] = (), tenant: str = TENANT) -> None:
        """Ghi CSDL của doanh nghiệp bằng một kết nối riêng — dựng trạng thái cho ca."""
        with psycopg.connect(self.db.tenant_conninfo(tenant, f"tenant_{tenant}")) as connection:
            connection.execute(sql, params)


@pytest.fixture
def kit(db_server: DbServer, tmp_path: Path) -> Iterator[Kit]:
    """CSDL Minh Long, Đại Việt trống; bộ chạy nền không tự chạy — ca gọi `drain` khi cần."""
    for code in ("minhlong", "daiviet"):
        db_server.create_tenant(code)
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()
    embedder = FakeEmbeddingProvider()
    context = stub_context(embedder=embedder, files=FileStore(tmp_path))
    client = TestClient(create_app(context), raise_server_exceptions=False)
    yield Kit(context=context, client=client, db=db_server, files_root=tmp_path, embedder=embedder)
    context.close()
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()


def resolver_with(kit: Kit, chat: FakeChatProvider) -> Callable[[str], ModelSet]:
    """Bộ chọn mô hình trả mô hình giả cho trước, giữ nguyên bộ nhúng của doanh nghiệp — ca thay
    `kit.context.models.resolve` bằng hàm này để dựng mô hình chậm hay mô hình làm việc khác lúc soạn câu trả lời."""
    original = kit.context.models.resolve

    def resolve(tenant_code: str) -> ModelSet:
        return replace(original(tenant_code), chat_model=chat)

    return resolve
