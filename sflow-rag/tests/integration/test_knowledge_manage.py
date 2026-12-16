"""Quản lý kho tri thức qua điểm cuối, trên PostgreSQL thật: bảng tài liệu kèm lọc, sắp, số liệu đầu trang; chi tiết và
lịch sử; danh sách đoạn; sửa tên, đổi phạm vi; thay tệp; xử lý lại; tải tệp gốc theo phạm vi đọc; xoá."""

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from dev.be_stub import app as stub_app
from dev.be_stub.seed import load_seed
from sflow_rag.context import AppContext
from sflow_rag.main import create_app
from sflow_rag.storage.file_store import FileStore
from tests.conftest import BuiltFiles
from tests.db_server import DbServer
from tests.support import bearer, stub_context

DOCUMENTS = "/api/t/knowledge/documents"
TENANT = "minhlong"
ADMIN = 1
"""Quản trị Minh Long — có quyền quản lý kho."""

HR_STAFF = 6
"""Đặng Thị Ngọc, Phòng Nhân sự (thuộc Khối Văn phòng) — chỉ được hỏi trợ lý."""

PLANNING_STAFF = 5
"""Hoàng Minh Tuấn, Phòng Kế hoạch sản xuất (thuộc Khối Sản xuất) — chỉ được hỏi trợ lý."""

HR_ROLE_HOLDER = 11
"""Châu Thị Diễm, giữ vai trò Nhân sự — chỉ được hỏi trợ lý."""

OFFICE = 3
"""Khối Văn phòng."""

HR_ROLE = 4
"""Vai trò Nhân sự của Minh Long."""

FAKE_VERSION = "fake-embedding@768/c1"
MB = 1024 * 1024


@pytest.fixture
def context(db_server: DbServer, tmp_path: Path) -> Iterator[AppContext]:
    """CSDL Minh Long, Đại Việt trống; kho tệp ở thư mục tạm; bộ nhúng giả."""
    for code in ("minhlong", "daiviet"):
        db_server.create_tenant(code)
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()
    app_context = stub_context(files=FileStore(tmp_path))
    yield app_context
    app_context.close()
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()


@pytest.fixture
def client(context: AppContext) -> TestClient:
    """Ứng dụng nối BE giả lập và CSDL kiểm thử; bộ chạy nền không khởi động — ca tự chạy hàng đợi khi cần."""
    return TestClient(create_app(context), raise_server_exceptions=False)


def _call(
    client: TestClient, method: str, path: str, user: int = ADMIN, tenant: str = TENANT, **kwargs: Any
) -> tuple[int, dict[str, Any]]:
    response = client.request(method, path, headers=bearer(tenant, user), **kwargs)
    return response.status_code, response.json()


def _upload(
    client: TestClient, path: Path, meta: dict[str, object], tenant: str = TENANT, user: int = ADMIN
) -> dict[str, Any]:
    files = {"file": (path.name, path.read_bytes(), "application/octet-stream")}
    status_code, body = _call(client, "POST", DOCUMENTS, user, tenant, files=files, data={"meta": json.dumps(meta)})
    assert status_code == 202, body
    data: dict[str, Any] = body["data"]
    return data


def _index(context: AppContext, tenant: str = TENANT) -> int:
    """Làm hết việc đánh chỉ mục đang tới lượt của doanh nghiệp, ngay trong ca."""
    return context.indexing.drain(tenant)


def _rows(db_server: DbServer, sql: str, params: tuple[object, ...] = (), tenant: str = TENANT) -> list[Any]:
    with psycopg.connect(db_server.tenant_conninfo(tenant, f"tenant_{tenant}")) as connection:
        return connection.execute(sql, params).fetchall()


@pytest.fixture
def library(client: TestClient, context: AppContext, built_files: BuiltFiles) -> dict[str, int]:
    """Kho Minh Long ba tài liệu đã dùng được: quy chế nghỉ phép (PDF, Khối Văn phòng), nội quy lao động, chương trình
    du lịch hè (có một đoạn bị gắn cờ). Trả khoá tài liệu theo tên ngắn."""
    leave = _upload(
        client,
        built_files[(TENANT, "quy-che-nghi-phep")],
        {"docName": "Quy chế nghỉ phép 2026", "scopeType": "DEPARTMENT", "scopeDeptId": OFFICE},
    )
    rules = _upload(client, built_files[(TENANT, "noi-quy-lao-dong")], {"docName": "Nội quy lao động"})
    trip = _upload(client, built_files[(TENANT, "du-lich-he")], {"docName": "Du lịch hè"})
    assert _index(context) == 3
    return {"leave": leave["id"], "rules": rules["id"], "trip": trip["id"]}


def test_bang_tai_lieu_moi_nhat_truoc_kem_so_lieu_ca_kho(
    client: TestClient, db_server: DbServer, library: dict[str, int]
) -> None:
    """Ba tài liệu dùng được, mới tải lên trước; số liệu đầu trang: 3 dùng được, số đoạn bằng tổng đoạn trong CSDL, trần
    5.000 của gói Nâng cao, 243 lượt hỏi tháng này, chưa dùng khoá riêng, dung lượng gồm cả tệp đính kèm đơn."""
    status_code, body = _call(client, "GET", DOCUMENTS)
    assert status_code == 200, body
    assert [row["id"] for row in body["data"]] == [library["trip"], library["rules"], library["leave"]]
    assert [row["status"] for row in body["data"]] == ["INDEXED"] * 3
    assert body["meta"]["totalElements"] == 3
    summary = body["meta"]["summary"]
    chunk_total = _rows(db_server, "SELECT SUM(chunk_count) FROM knowledge_documents")[0][0]
    file_bytes = _rows(db_server, "SELECT SUM(file_size) FROM knowledge_files")[0][0]
    attachments = load_seed().tenants[TENANT].ticket_attachment_bytes
    assert summary == {
        "total": 3,
        "indexed": 3,
        "processing": 0,
        "failed": 0,
        "packageName": "Nâng cao",
        "chunkUsed": chunk_total,
        "chunkLimit": 5000,
        "aiCallUsed": 243,
        "aiCallLimit": 500,
        "usesOwnKey": False,
        "storageUsedMb": round((file_bytes + attachments) / MB, 1),
        "storageLimitMb": 5 * 1024,
    }


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ({"flaggedOnly": "true"}, ["trip"]),
        ({"q": "QUY CHE"}, ["leave"]),
        ({"q": "lao đ"}, ["rules"]),
        ({"scopeType": "DEPARTMENT"}, ["leave"]),
        ({"fileType": ["PDF", "DOCX"]}, ["leave"]),
        ({"status": ["UPLOADED", "FAILED"]}, []),
        ({"stage": "EMBED"}, []),
        ({"sort": "docName,asc"}, ["trip", "rules", "leave"]),
    ],
)
def test_loc_va_sap_bang_tai_lieu(
    client: TestClient, library: dict[str, int], query: dict[str, object], expected: list[str]
) -> None:
    """Lọc cờ, từ khoá không phân biệt hoa thường và dấu, phạm vi, loại tệp và trạng thái chọn nhiều, giai đoạn; sắp
    theo tên. Số liệu đầu trang không đổi theo bộ lọc."""
    status_code, body = _call(client, "GET", DOCUMENTS, params=query)
    assert status_code == 200, body
    assert [row["id"] for row in body["data"]] == [library[name] for name in expected]
    assert body["meta"]["summary"]["total"] == 3


@pytest.mark.parametrize("query", [{"sort": "fileSize,asc"}, {"status": "DONE"}, {"size": "500"}])
def test_tham_so_bang_sai_thi_400(client: TestClient, query: dict[str, str]) -> None:
    """Trường sắp xếp lạ, trạng thái không có, cỡ trang quá 100 → 400 "Dữ liệu gửi lên chưa hợp lệ"."""
    status_code, body = _call(client, "GET", DOCUMENTS, params=query)
    assert status_code == 400
    assert body["error"]["code"] == "MSG-58"


def test_doanh_nghiep_dung_khoa_rieng_thay_trong_so_lieu(client: TestClient) -> None:
    """Đại Việt có khoá mô hình riêng: số liệu đầu trang báo dùng khoá riêng và lượt hỏi của Đại Việt."""
    status_code, body = _call(client, "GET", DOCUMENTS, tenant="daiviet")
    assert status_code == 200, body
    assert body["data"] == []
    assert (body["meta"]["summary"]["usesOwnKey"], body["meta"]["summary"]["aiCallUsed"]) == (True, 1250)


def test_nguoi_khong_quan_ly_kho_khong_xem_duoc_bang(client: TestClient) -> None:
    """Nhân viên chỉ được hỏi trợ lý mở bảng kho tri thức → 403 "không có quyền"."""
    status_code, body = _call(client, "GET", DOCUMENTS, user=HR_STAFF)
    assert status_code == 403
    assert body["error"]["code"] == "MSG-30"


def test_chi_tiet_co_lich_su_va_phien_ban_chi_muc(client: TestClient, library: dict[str, int]) -> None:
    """Chi tiết quy chế nghỉ phép: 3 trang, phiên bản chỉ mục trùng phiên bản hiện hành, một lần thử thành công."""
    status_code, body = _call(client, "GET", f"{DOCUMENTS}/{library['leave']}")
    assert status_code == 200, body
    detail = body["data"]
    assert (detail["pageCount"], detail["indexVersion"], detail["currentIndexVersion"]) == (
        3,
        FAKE_VERSION,
        FAKE_VERSION,
    )
    assert [(run["attempt"], run["result"], run["forReplacement"]) for run in detail["runs"]] == [(1, "SUCCESS", False)]
    assert detail["scope"]["department"] == {"id": OFFICE, "name": "Khối Văn phòng"}


def test_tai_lieu_cua_doanh_nghiep_khac_la_khong_tim_thay(
    client: TestClient, context: AppContext, built_files: BuiltFiles
) -> None:
    """Tài liệu của Đại Việt: quản trị Minh Long hỏi đúng khoá đó → 404, như tài liệu không tồn tại."""
    other = _upload(client, built_files[("daiviet", "xuat-nhap-kho")], {"docName": "Xuất nhập kho"}, tenant="daiviet")
    with context.open_tenant_connection(TENANT):
        pass  # cấu trúc bảng áp lười ở lần chạm đầu
    for path in (f"{DOCUMENTS}/{other['id']}", f"{DOCUMENTS}/{other['id']}/chunks", f"{DOCUMENTS}/{other['id']}/file"):
        status_code, body = _call(client, "GET", path)
        assert status_code == 404, path
        assert body["error"]["code"] == "MSG-32"


def test_danh_sach_doan_cua_tep_dang_dung(client: TestClient, db_server: DbServer, library: dict[str, int]) -> None:
    """Đoạn theo số thứ tự, vị trí và trang; lọc đoạn bị gắn cờ; tìm từ khoá trong nội dung không phân biệt dấu."""
    status_code, body = _call(client, "GET", f"{DOCUMENTS}/{library['leave']}/chunks")
    assert status_code == 200, body
    expected = _rows(db_server, "SELECT chunk_count FROM knowledge_documents WHERE id = %s", (library["leave"],))[0][0]
    assert [chunk["seq"] for chunk in body["data"]] == list(range(1, expected + 1))
    assert body["meta"]["size"] == 50
    first = body["data"][0]
    assert set(first) == {"seq", "position", "page", "content", "flagged"}
    assert first["page"] == 1

    _, flagged = _call(client, "GET", f"{DOCUMENTS}/{library['trip']}/chunks", params={"flaggedOnly": "true"})
    assert [chunk["flagged"] for chunk in flagged["data"]] == [True]

    _, found = _call(client, "GET", f"{DOCUMENTS}/{library['leave']}/chunks", params={"q": "NGHI PHEP"})
    assert found["meta"]["totalElements"] >= 1
    assert all("nghỉ phép" in (chunk["content"] + (chunk["position"] or "")).lower() for chunk in found["data"])


def test_sua_ten_mo_ta(client: TestClient, library: dict[str, int]) -> None:
    """Sửa tên, mô tả → chi tiết mới; tên 2 ký tự → 400 ở ô tên; tài liệu không có → 404."""
    path = f"{DOCUMENTS}/{library['rules']}"
    status_code, body = _call(client, "PUT", path, json={"docName": "  Nội quy 2026 ", "description": "Bản mới"})
    assert status_code == 200, body
    assert (body["data"]["docName"], body["data"]["description"]) == ("Nội quy 2026", "Bản mới")

    status_code, body = _call(client, "PUT", path, json={"docName": "ab"})
    assert status_code == 400
    assert [item["key"] for item in body["error"]["fields"]] == ["docName"]

    status_code, body = _call(client, "PUT", f"{DOCUMENTS}/9999", json={"docName": "Không có"})
    assert (status_code, body["error"]["code"]) == (404, "MSG-32")


def test_doi_pham_vi_co_hieu_luc_ngay_voi_tai_tep_goc(client: TestClient, library: dict[str, int]) -> None:
    """Đổi quy chế sang vai trò Nhân sự: chi tiết mang tên vai trò; người giữ vai trò tải được tệp gốc, người Phòng Nhân
    sự (không giữ vai trò) không còn tải được. Thiếu vai trò, vai trò đã xoá → 400 đúng ô."""
    path = f"{DOCUMENTS}/{library['leave']}"
    assert client.get(f"{path}/file", headers=bearer(TENANT, HR_STAFF)).status_code == 200

    status_code, body = _call(client, "PUT", f"{path}/scope", json={"scopeType": "ROLE", "scopeRoleId": HR_ROLE})
    assert status_code == 200, body
    assert body["data"]["scope"] == {
        "scopeType": "ROLE",
        "department": None,
        "role": {"id": HR_ROLE, "name": "Nhân sự"},
    }
    assert client.get(f"{path}/file", headers=bearer(TENANT, HR_ROLE_HOLDER)).status_code == 200
    assert client.get(f"{path}/file", headers=bearer(TENANT, HR_STAFF)).status_code == 404

    for scope, field in (
        ({"scopeType": "ROLE"}, "scopeRoleId"),
        ({"scopeType": "ROLE", "scopeRoleId": 77}, "scopeRoleId"),
    ):
        status_code, body = _call(client, "PUT", f"{path}/scope", json=scope)
        assert status_code == 400, scope
        assert [item["key"] for item in body["error"]["fields"]] == [field]


def test_tai_tep_goc_theo_pham_vi_doc(client: TestClient, library: dict[str, int], built_files: BuiltFiles) -> None:
    """Quản trị tải được đúng từng byte, tên gốc trong tiêu đề lưu tệp, chặn đoán kiểu nội dung; người Phòng Nhân sự
    (thuộc Khối Văn phòng) tải được; người Phòng Kế hoạch (Khối Sản xuất) nhận 404 như tài liệu không có; thế hệ tệp
    đã đổi → 404."""
    path = f"{DOCUMENTS}/{library['leave']}/file"
    response = client.get(path, headers=bearer(TENANT, ADMIN))
    assert response.status_code == 200
    assert response.content == built_files[(TENANT, "quy-che-nghi-phep")].read_bytes()
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["content-disposition"].startswith('attachment; filename="')
    assert "filename*=UTF-8''" in response.headers["content-disposition"]

    assert client.get(path, headers=bearer(TENANT, HR_STAFF), params={"generation": 1}).status_code == 200
    denied = client.get(path, headers=bearer(TENANT, PLANNING_STAFF))
    assert (denied.status_code, denied.json()["error"]["code"]) == (404, "MSG-32")
    stale = client.get(path, headers=bearer(TENANT, HR_STAFF), params={"generation": 2})
    assert (stale.status_code, stale.json()["error"]["code"]) == (404, "MSG-32")


def test_thay_tep_ban_cu_van_phuc_vu_toi_khi_ban_moi_dung_duoc(
    client: TestClient, context: AppContext, db_server: DbServer, library: dict[str, int], built_files: BuiltFiles
) -> None:
    """Thay tệp nội quy: 202 kèm bản thay chờ xử lý, tài liệu vẫn dùng được; thay lần nữa khi bản mới còn chờ → 409;
    xoá hay xử lý lại lúc đó cũng 409. Đánh chỉ mục xong: thế hệ 2 là tệp đang dùng, tệp cũ mất cả dòng lẫn trên đĩa."""
    path = f"{DOCUMENTS}/{library['rules']}"
    old_url = _rows(db_server, "SELECT file_url FROM knowledge_files WHERE document_id = %s", (library["rules"],))[0][0]
    new_file = built_files[(TENANT, "cong-tac-phi")]
    files = {"file": (new_file.name, new_file.read_bytes(), "application/octet-stream")}
    status_code, body = _call(client, "PUT", f"{path}/file", files=files)
    assert status_code == 202, body
    assert body["data"]["status"] == "INDEXED"
    assert body["data"]["replacement"]["status"] == "UPLOADED"
    assert body["data"]["replacement"]["fileName"] == new_file.name

    busy_calls: list[tuple[str, str, dict[str, Any]]] = [
        ("PUT", "/file", {"files": files}),
        ("DELETE", "", {}),
        ("POST", "/reindex", {}),
    ]
    for method, sub_path, kwargs in busy_calls:
        response = client.request(method, f"{path}{sub_path}", headers=bearer(TENANT, ADMIN), **kwargs)
        assert (response.status_code, response.json()["error"]["code"]) == (409, "MSG-136"), method

    assert _index(context) == 1
    state = _rows(
        db_server, "SELECT generation, status FROM knowledge_files WHERE document_id = %s", (library["rules"],)
    )
    assert state == [(2, "INDEXED")]
    assert not context.files.path_of(old_url).exists()
    _, detail = _call(client, "GET", path)
    assert (detail["data"]["fileName"], detail["data"]["replacement"]) == (new_file.name, None)


def test_thay_tep_cua_tai_lieu_loi_la_thay_thang(
    client: TestClient, context: AppContext, db_server: DbServer, built_files: BuiltFiles
) -> None:
    """Bản quét lỗi ở lần đầu: xử lý lại bị từ chối kèm câu "là bản quét ảnh… hãy tải bản có chữ"; thay bằng tệp có
    chữ → tệp lỗi bị bỏ, tài liệu về chờ xử lý không còn lỗi; đánh chỉ mục xong thì dùng được."""
    scanned = _upload(client, built_files[(TENANT, "quyet-dinh-bo-nhiem")], {"docName": "Quyết định bổ nhiệm"})
    _index(context)
    path = f"{DOCUMENTS}/{scanned['id']}"
    _, before = _call(client, "GET", path)
    assert before["data"]["failure"]["reason"] == "SCANNED"
    status_code, body = _call(client, "POST", f"{path}/reindex")
    assert (status_code, body["error"]["code"]) == (409, "MSG-127")
    assert "bản quét ảnh" in body["error"]["message"]

    text = built_files[(TENANT, "noi-quy-lao-dong")]
    status_code, body = _call(client, "PUT", f"{path}/file", files={"file": (text.name, text.read_bytes())})
    assert status_code == 202, body
    assert (body["data"]["status"], body["data"]["failure"], body["data"]["replacement"]) == ("UPLOADED", None, None)
    assert _rows(db_server, "SELECT generation, status FROM knowledge_files") == [(2, "UPLOADED")]
    _index(context)
    _, after = _call(client, "GET", path)
    assert after["data"]["status"] == "INDEXED"


def test_xu_ly_lai_tep_het_luot_thu(
    client: TestClient, context: AppContext, db_server: DbServer, library: dict[str, int], built_files: BuiltFiles
) -> None:
    """Tài liệu đang dùng được → xử lý lại bị 409 "đang ở trạng thái Dùng được". Tài liệu lỗi vì hết lượt thử → 202, về
    chờ xử lý với số lần thử 0; chạy lại thì dùng được."""
    status_code, body = _call(client, "POST", f"{DOCUMENTS}/{library['trip']}/reindex")
    assert (status_code, body["error"]["code"]) == (409, "MSG-34")
    assert "Dùng được" in body["error"]["message"]

    failed = _upload(client, built_files[("minhlong", "quy-che-nghi-phep")], {"docName": "Bản lỗi"})
    with psycopg.connect(db_server.tenant_conninfo(TENANT, f"tenant_{TENANT}")) as connection:
        connection.execute(
            "UPDATE knowledge_files SET status = 'FAILED', failure_reason = 'RETRY_EXHAUSTED', attempt_count = 3, "
            "current_stage = 'EMBED' WHERE document_id = %s",
            (failed["id"],),
        )
        connection.execute("UPDATE knowledge_documents SET status = 'FAILED' WHERE id = %s", (failed["id"],))
    status_code, body = _call(client, "POST", f"{DOCUMENTS}/{failed['id']}/reindex")
    assert status_code == 202, body
    assert body["data"]["status"] == "UPLOADED"
    assert body["data"]["progress"] == {"stage": None, "attempt": 0, "maxAttempts": 3, "nextRetryAt": None}
    assert body["data"]["failure"] is None
    _index(context)
    _, after = _call(client, "GET", f"{DOCUMENTS}/{failed['id']}")
    assert after["data"]["status"] == "INDEXED"


def test_xoa_tai_lieu_go_moi_tep_doan_lich_su_va_bao_so_doan(
    client: TestClient, context: AppContext, db_server: DbServer, library: dict[str, int]
) -> None:
    """Xoá quy chế: `data: null`; không còn dòng tệp, đoạn, lịch sử nào của nó; tệp gốc mất khỏi đĩa; platform-service
    nhận tổng số đoạn mới; xoá lần nữa → 404."""
    document_id = library["leave"]
    url = _rows(db_server, "SELECT file_url FROM knowledge_files WHERE document_id = %s", (document_id,))[0][0]
    status_code, body = _call(client, "DELETE", f"{DOCUMENTS}/{document_id}")
    assert (status_code, body["data"]) == (200, None)
    assert _rows(db_server, "SELECT id FROM knowledge_files WHERE document_id = %s", (document_id,)) == []
    remaining_chunks = _rows(db_server, "SELECT COUNT(*) FROM knowledge_chunks")[0][0]
    remaining_runs = _rows(db_server, "SELECT COUNT(*) FROM knowledge_index_runs")[0][0]
    remaining_total = _rows(db_server, "SELECT SUM(chunk_count) FROM knowledge_documents")[0][0]
    assert remaining_chunks == remaining_total
    assert remaining_runs == 2
    assert not context.files.path_of(url).exists()
    assert stub_app.KNOWLEDGE_CHUNK_COUNTS[TENANT] == remaining_total
    status_code, body = _call(client, "DELETE", f"{DOCUMENTS}/{document_id}")
    assert (status_code, body["error"]["code"]) == (404, "MSG-32")


def test_tai_len_nhu_trinh_duyet_gui_phan_meta_dang_tep_json(client: TestClient, built_files: BuiltFiles) -> None:
    """Giao diện gửi `FormData` với phần `meta` là một `Blob` JSON (đến như một tệp tên `blob`) → vẫn nhận, 202."""
    path = built_files[(TENANT, "du-lich-he")]
    meta = json.dumps({"docName": "Du lịch hè", "scopeType": "ALL"}).encode()
    files = {"file": (path.name, path.read_bytes(), "text/plain"), "meta": ("blob", meta, "application/json")}
    status_code, body = _call(client, "POST", DOCUMENTS, files=files)
    assert status_code == 202, body
    assert body["data"]["docName"] == "Du lịch hè"
