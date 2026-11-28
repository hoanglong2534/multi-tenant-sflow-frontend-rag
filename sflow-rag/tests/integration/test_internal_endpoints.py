"""Ba điểm cuối nội bộ rag-service cung cấp cho service Java, trên PostgreSQL thật: xuất dữ liệu cá nhân (phiên và tin
nhắn hỏi đáp), ẩn danh (xoá mọi phiên, gọi lại lần hai trả 0), dung lượng tài liệu tri thức; thiếu hay sai mã xác thực
nội bộ thì bị từ chối."""

from collections.abc import Iterator
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from sflow_rag.context import AppContext
from sflow_rag.main import create_app
from sflow_rag.storage.file_store import FileStore
from tests.conftest import TEST_INTERNAL_TOKEN, BuiltFiles
from tests.db_server import DbServer
from tests.fixtures.rag.catalog import load_manifest
from tests.knowledge_library import upload
from tests.support import bearer, stub_context

ADMIN = 1
"""Quản trị doanh nghiệp — người thao tác ở org-service khi xuất, ẩn danh dữ liệu."""

EMPLOYEE = 10
"""Tạ Thị Xuân, Minh Long — người có dữ liệu hỏi đáp."""

COLLEAGUE = 9
"""Lưu Văn Hậu, cùng nhóm — dữ liệu của người này phải còn nguyên."""

SESSIONS = "/api/t/ai/sessions"


@pytest.fixture(scope="module")
def context(db_server: DbServer, tmp_path_factory: pytest.TempPathFactory) -> Iterator[AppContext]:
    """CSDL Minh Long dựng lại; kho tệp tạm; mô hình giả."""
    db_server.create_tenant("minhlong")
    app_context = stub_context(files=FileStore(tmp_path_factory.mktemp("internal-files")))
    yield app_context
    app_context.close()


@pytest.fixture(scope="module")
def client(context: AppContext) -> TestClient:
    """Ứng dụng nối BE giả lập và CSDL kiểm thử."""
    return TestClient(create_app(context), raise_server_exceptions=False)


def _internal(user: int = ADMIN, token: str | None = TEST_INTERNAL_TOKEN) -> dict[str, str]:
    headers = bearer("minhlong", user)
    if token is not None:
        headers["X-Internal-Token"] = token
    return headers


def _greet(client: TestClient, user: int, times: int) -> None:
    """Mở một phiên của người dùng và gửi vài câu chào (không cần tài liệu, không gọi mô hình)."""
    response = client.post(SESSIONS, headers=bearer("minhlong", user))
    session_id = response.json()["data"]["id"]
    for _ in range(times):
        sent = client.post(
            f"{SESSIONS}/{session_id}/messages", headers=bearer("minhlong", user), json={"question": "Xin chào"}
        )
        assert sent.status_code == 200, sent.json()


def _data(response: Any) -> Any:
    assert response.status_code == 200, response.json()
    return response.json()["data"]


@pytest.mark.parametrize("token", [None, "sai-ma"])
def test_thieu_hoac_sai_ma_xac_thuc_noi_bo_bi_tu_choi(client: TestClient, token: str | None) -> None:
    """Thiếu hay sai mã xác thực nội bộ → 403 ở cả ba điểm cuối, kể cả khi mã thông báo người dùng hợp lệ."""
    for method, path in (
        ("GET", f"/internal/personal-data/{EMPLOYEE}"),
        ("POST", f"/internal/personal-data/{EMPLOYEE}/anonymize"),
        ("GET", "/internal/storage/knowledge-files"),
    ):
        response = client.request(method, path, headers=_internal(token=token))
        assert (response.status_code, response.json()["error"]["code"]) == (403, "MSG-30"), path


def test_xuat_roi_an_danh_du_lieu_ca_nhan(client: TestClient) -> None:
    """Xuất: hai phần (phiên, tin nhắn) đúng tên theo ngôn ngữ, đủ câu hỏi lẫn câu trả lời của người đó, không có của
    người khác. Ẩn danh: xoá mọi phiên của người đó, gọi lại trả 0, 0; xuất lại thì rỗng; dữ liệu người khác còn."""
    _greet(client, EMPLOYEE, 2)
    _greet(client, EMPLOYEE, 1)
    _greet(client, COLLEAGUE, 1)

    exported = _data(client.get(f"/internal/personal-data/{EMPLOYEE}", headers=_internal()))
    assert exported["module"] == "assistant"
    sessions, messages = exported["sections"]
    assert (sessions["key"], sessions["title"]) == ("chatSessions", "Phiên hỏi đáp trợ lý")
    assert (messages["key"], messages["title"]) == ("chatMessages", "Tin nhắn hỏi đáp")
    assert len(sessions["rows"]) == 2
    assert set(sessions["rows"][0]) == {"id", "title", "createdAt", "updatedAt"}
    assert len(messages["rows"]) == 6
    assert {row["senderType"] for row in messages["rows"]} == {"USER", "ASSISTANT"}
    english = _data(client.get(f"/internal/personal-data/{EMPLOYEE}", headers={**_internal(), "Accept-Language": "en"}))
    assert english["sections"][0]["title"] == "Assistant chat sessions"

    assert _data(client.post(f"/internal/personal-data/{EMPLOYEE}/anonymize", headers=_internal())) == {
        "deletedSessions": 2,
        "deletedMessages": 6,
    }
    again = _data(client.post(f"/internal/personal-data/{EMPLOYEE}/anonymize", headers=_internal()))
    assert again == {"deletedSessions": 0, "deletedMessages": 0}
    emptied = _data(client.get(f"/internal/personal-data/{EMPLOYEE}", headers=_internal()))
    assert [section["rows"] for section in emptied["sections"]] == [[], []]
    colleague = _data(client.get(f"/internal/personal-data/{COLLEAGUE}", headers=_internal()))
    assert len(colleague["sections"][1]["rows"]) == 2


def test_dung_luong_tai_lieu_tri_thuc(
    client: TestClient, context: AppContext, db_server: DbServer, built_files: BuiltFiles
) -> None:
    """Tổng dung lượng bằng tổng kích thước mọi tệp tri thức đang lưu, kể cả tệp chưa đánh chỉ mục xong."""
    document = next(item for item in load_manifest().documents_of("minhlong") if item.key == "huong-dan-email")
    upload(client, built_files, document)
    total = _data(client.get("/internal/storage/knowledge-files", headers=_internal()))["totalBytes"]
    with psycopg.connect(db_server.tenant_conninfo("minhlong", "tenant_minhlong")) as connection:
        row = connection.execute("SELECT COALESCE(SUM(file_size), 0) FROM knowledge_files").fetchone()
    assert row is not None
    assert total == row[0] > 0
    context.indexing.drain("minhlong")
