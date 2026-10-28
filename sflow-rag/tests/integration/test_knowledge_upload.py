"""Tải tài liệu tri thức lên qua điểm cuối, trên PostgreSQL thật: dòng tài liệu trả về, dòng trong CSDL, tệp trên đĩa,
hết dung lượng, chạm trần số đoạn, ghi CSDL lỗi thì không để lại tệp."""

import hashlib
import json
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient

from dev.be_stub.seed import load_seed
from sflow_rag.context import AppContext
from sflow_rag.knowledge import repository
from sflow_rag.knowledge.quota import BYTES_PER_GB
from sflow_rag.main import create_app
from sflow_rag.storage.file_store import FileStore
from tests.conftest import BuiltFiles
from tests.db_server import DbServer
from tests.support import bearer, stub_context

UPLOAD_PATH = "/api/t/knowledge/documents"
MINHLONG_ADMIN = 1
OFFICE_DEPARTMENT = 3
"""Khối Văn phòng của Minh Long."""

QUOTA_LEFT_BYTES = 1024
"""Dung lượng còn trống khi thử nhánh hết dung lượng."""


@pytest.fixture
def context(db_server: DbServer, tmp_path: Path) -> Iterator[AppContext]:
    """CSDL Minh Long, Đại Việt dựng lại trống; kho tệp ở thư mục tạm của ca."""
    for code in ("minhlong", "daiviet"):
        db_server.create_tenant(code)
    app_context = stub_context()
    app_context.files = FileStore(tmp_path)
    yield app_context
    app_context.close()


@pytest.fixture
def client(context: AppContext) -> TestClient:
    """Ứng dụng nối BE giả lập và CSDL kiểm thử."""
    return TestClient(create_app(context), raise_server_exceptions=False)


def _upload(client: TestClient, path: Path, meta: dict[str, object], tenant: str = "minhlong") -> dict[str, object]:
    files = {"file": (path.name, path.read_bytes(), "application/octet-stream")}
    response = client.post(UPLOAD_PATH, files=files, data={"meta": json.dumps(meta)}, headers=bearer(tenant, 1))
    body: dict[str, object] = response.json()
    body["status_code"] = response.status_code
    return body


def _rows(db_server: DbServer, tenant: str, sql: str) -> list[tuple[object, ...]]:
    with psycopg.connect(db_server.tenant_conninfo(tenant, f"tenant_{tenant}")) as connection:
        return connection.execute(sql).fetchall()


def _stored_files(context: AppContext) -> list[Path]:
    return [path for path in context.files.root.rglob("*") if path.is_file()]


def test_tai_len_thanh_cong_tra_dong_cho_xu_ly_ghi_csdl_va_luu_tep(
    client: TestClient, context: AppContext, db_server: DbServer, built_files: BuiltFiles
) -> None:
    """Quy chế nghỉ phép PDF 3 trang, phạm vi Khối Văn phòng: 202 kèm dòng tài liệu chờ xử lý; CSDL có tài liệu và tệp
    thế hệ 1 chờ xử lý (đúng số trang, băm nội dung); tệp nằm trong thư mục của Minh Long, đúng từng byte."""
    pdf = built_files[("minhlong", "quy-che-nghi-phep")]
    meta = {"docName": "Quy chế nghỉ phép 2026", "description": "", "scopeType": "DEPARTMENT", "scopeDeptId": 3}
    body = _upload(client, pdf, meta)
    assert body["status_code"] == 202, body
    row = body["data"]
    assert isinstance(row, dict)
    assert row["status"] == "UPLOADED"
    assert row["description"] is None
    assert row["fileType"] == "PDF"
    assert row["fileSize"] == pdf.stat().st_size
    assert row["progress"] == {"stage": None, "attempt": 0, "maxAttempts": 3, "nextRetryAt": None}
    assert row["scope"]["department"]["id"] == OFFICE_DEPARTMENT
    assert row["uploadedBy"]["name"] == "Lê Hoàng Yến"
    assert (row["chunkCount"], row["failure"], row["replacement"]) == (None, None, None)

    files = _rows(
        db_server, "minhlong", "SELECT status, generation, page_count, content_hash, file_url FROM knowledge_files"
    )
    assert len(files) == 1
    status, generation, page_count, content_hash, file_url = files[0]
    assert (status, generation, page_count) == ("UPLOADED", 1, 3)
    assert content_hash == hashlib.sha256(pdf.read_bytes()).hexdigest()
    assert str(file_url).startswith("tenant_minhlong/knowledge/")
    assert context.files.read(str(file_url)) == pdf.read_bytes()


def test_tai_lieu_cua_dai_viet_nam_o_csdl_va_thu_muc_cua_dai_viet(
    client: TestClient, context: AppContext, db_server: DbServer, built_files: BuiltFiles
) -> None:
    """Quản trị Đại Việt tải lên: dòng ghi vào CSDL Đại Việt, tệp vào thư mục Đại Việt; Minh Long không có gì."""
    txt = built_files[("daiviet", "xuat-nhap-kho")]
    assert _upload(client, txt, {"docName": "Quy trình xuất nhập kho"}, tenant="daiviet")["status_code"] == 202
    assert len(_rows(db_server, "daiviet", "SELECT id FROM knowledge_documents")) == 1
    with context.open_tenant_connection("minhlong"):
        pass  # cấu trúc bảng áp lười ở lần chạm đầu — chạm để có bảng mà so
    assert _rows(db_server, "minhlong", "SELECT id FROM knowledge_documents") == []
    assert all("tenant_daiviet" in path.as_posix() for path in _stored_files(context))


def test_het_dung_luong_thi_429_khong_luu_tep_khong_ghi_csdl(
    client: TestClient,
    context: AppContext,
    db_server: DbServer,
    built_files: BuiltFiles,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Tệp đính kèm đơn đã dùng gần hết 5 GB của gói Nâng cao → 429 "Không tải tệp lên được"; không lưu tệp, không
    ghi dòng nào."""
    seed_tenant = load_seed().tenants["minhlong"]
    monkeypatch.setattr(seed_tenant, "ticket_attachment_bytes", 5 * BYTES_PER_GB - QUOTA_LEFT_BYTES)
    body = _upload(client, built_files[("minhlong", "noi-quy-lao-dong")], {"docName": "Nội quy lao động"})
    assert body["status_code"] == 429
    assert body["error"]["code"] == "MSG-41"  # type: ignore[index]
    assert _stored_files(context) == []
    assert _rows(db_server, "minhlong", "SELECT id FROM knowledge_documents") == []


def test_kho_cham_tran_so_doan_thi_429(client: TestClient, db_server: DbServer, built_files: BuiltFiles) -> None:
    """Một tài liệu đang dùng được có 5.000 đoạn (trần gói Nâng cao) → tài liệu tiếp theo bị 429 kèm số liệu."""
    txt = built_files[("minhlong", "noi-quy-lao-dong")]
    assert _upload(client, txt, {"docName": "Nội quy lao động"})["status_code"] == 202
    with psycopg.connect(db_server.tenant_conninfo("minhlong", "tenant_minhlong")) as connection:
        connection.execute("UPDATE knowledge_files SET status = 'INDEXED'")
        connection.execute(
            "UPDATE knowledge_documents d SET status = 'INDEXED', chunk_count = 5000, active_file_id = f.id "
            "FROM knowledge_files f WHERE f.document_id = d.id"
        )
    body = _upload(client, txt, {"docName": "Nội quy lao động bản 2"})
    assert body["status_code"] == 429
    error = body["error"]
    assert isinstance(error, dict)
    assert error["code"] == "MSG-121"
    assert "5000/5000" in error["message"]


def test_ghi_csdl_loi_thi_xoa_tep_vua_luu(
    client: TestClient, context: AppContext, built_files: BuiltFiles, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Ghi tài liệu vào CSDL lỗi giữa chừng → 500 "thao tác chưa được thực hiện" kèm mã tham chiếu; tệp vừa lưu bị
    xoá."""

    def broken_insert(*_args: object) -> int:
        raise RuntimeError("giả lập ghi CSDL lỗi")

    monkeypatch.setattr(repository, "insert_document", broken_insert)
    body = _upload(client, built_files[("minhlong", "noi-quy-lao-dong")], {"docName": "Nội quy lao động"})
    assert body["status_code"] == 500
    assert body["error"]["code"] == "MSG-59"  # type: ignore[index]
    assert _stored_files(context) == []
