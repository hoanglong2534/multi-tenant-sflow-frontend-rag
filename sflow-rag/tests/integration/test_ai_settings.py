"""Khoá mô hình riêng, mức dùng trợ lý và tài liệu liên quan qua điểm cuối trên PostgreSQL thật, với tài liệu hư cấu đã
đánh chỉ mục, mô hình giả và BE giả lập: xem khoá dạng che, lưu / đổi / gỡ kèm nhật ký hoạt động, khoá riêng không
tính lượt, khoá riêng bị từ chối không lùi về khoá nền tảng, thử khoá, đánh chỉ mục bằng khoá riêng, trang mức dùng
một tháng, tài liệu liên quan theo mẫu đơn và theo đơn trong phạm vi đọc."""

from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from dev.be_stub import app as stub_app
from dev.be_stub.seed import load_seed
from sflow_rag.common.cache import MemoryCache
from sflow_rag.context import AppContext
from sflow_rag.llm.daily_cap import DailyCallCap
from sflow_rag.llm.embedding import LlmTemporaryError
from sflow_rag.llm.fake import FakeChatProvider, FakeEmbeddingProvider
from sflow_rag.main import create_app
from sflow_rag.security.audit import invalid_report_cache_key
from sflow_rag.security.crypto import encrypt_text
from sflow_rag.storage.file_store import FileStore
from tests.conftest import BuiltFiles
from tests.db_server import DbServer
from tests.fixtures.rag.catalog import can_read, document_title, load_manifest
from tests.knowledge_library import Library, load_library, upload
from tests.support import bearer, stub_context

TENANTS = ("minhlong", "daiviet")
CONFIG = "/api/t/ai/config"
USAGE = "/api/t/ai/usage"
RELATED = "/api/t/ai/related-documents"
SESSIONS = "/api/t/ai/sessions"

ADMIN = 1
"""Quản trị doanh nghiệp — id 1 ở cả hai doanh nghiệp mẫu."""

EDITOR = 12
"""Kiều Văn Phúc, Minh Long — giữ vai trò Biên tập tri thức (quản lý kho, không phải quản trị)."""

EMPLOYEE = 10
"""Tạ Thị Xuân, Minh Long, vai trò Nhân viên — không quản lý kho."""

GOOD_KEY = "AIzaKhoaRiengCuaMinhLong0000000000000"
"""Khoá riêng bộ giả coi là hợp lệ."""

OTHER_GOOD_KEY = "AIzaKhoaRiengThuHai000000000000000000"
"""Khoá hợp lệ thứ hai — để thử đổi khoá."""

BAD_KEY = "sk-khoa-khong-hop-le-0000000000"
"""Khoá bộ giả từ chối (không bắt đầu bằng AIza)."""

LEAVE_FORM_ID = 11
"""Mẫu đơn xin nghỉ phép, lĩnh vực Nhân sự."""

OWN_TICKET_ID = 1
"""Đơn nghỉ phép đang chờ của nhân viên mẫu."""

OTHER_TICKET_ID = 5
"""Đơn tạm ứng của người khác — nhân viên mẫu không xem được."""

LEAVE_QUESTION = "Nghỉ phép năm được bao nhiêu ngày?"


@pytest.fixture(scope="module")
def context(db_server: DbServer, tmp_path_factory: pytest.TempPathFactory) -> Iterator[AppContext]:
    """CSDL hai doanh nghiệp dựng lại; kho tệp tạm; bộ nhúng và mô hình trả lời giả."""
    for code in TENANTS:
        db_server.create_tenant(code)
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()
    app_context = stub_context(files=FileStore(tmp_path_factory.mktemp("ai-settings-files")))
    yield app_context
    app_context.close()
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()


@pytest.fixture(scope="module")
def client(context: AppContext) -> TestClient:
    """Ứng dụng nối BE giả lập và CSDL kiểm thử."""
    return TestClient(create_app(context), raise_server_exceptions=False)


@pytest.fixture(scope="module")
def library(client: TestClient, context: AppContext, built_files: BuiltFiles) -> Library:
    """Mọi tài liệu hư cấu đã đánh chỉ mục."""
    return load_library(client, context, built_files, TENANTS)


@pytest.fixture(autouse=True)
def fresh_state(context: AppContext) -> Iterator[None]:
    """Mỗi ca: khoá riêng, nhật ký, lượt hỏi của BE giả lập về dữ liệu mẫu; xoá mọi bản đệm; trần ngày mới."""
    _reset(context)
    yield
    _reset(context)


def _reset(context: AppContext) -> None:
    stub_app.LLM_KEY_OVERRIDES.clear()
    stub_app.AUDIT_LOGS.clear()
    stub_app.AI_CALL_DELTAS.clear()
    for code in (*TENANTS, "anphat"):
        context.models.forget(code)
        context.usage.forget(code)
        context.cache.delete(invalid_report_cache_key(code))
    context.daily_cap = DailyCallCap(MemoryCache(), 800)


def _call(
    client: TestClient, method: str, path: str, user: int = ADMIN, tenant: str = "minhlong", **kwargs: Any
) -> tuple[int, dict[str, Any]]:
    response = client.request(method, path, headers=bearer(tenant, user), **kwargs)
    return response.status_code, response.json()


def _audit(tenant: str = "minhlong") -> list[Any]:
    return [entry for code, entry in stub_app.AUDIT_LOGS if code == tenant]


def _used(client: TestClient, tenant: str = "minhlong") -> int:
    status_code, body = _call(client, "GET", SESSIONS, EMPLOYEE, tenant)
    assert status_code == 200, body
    used: int = body["meta"]["quota"]["used"]
    return used


def _ask(client: TestClient, question: str = LEAVE_QUESTION) -> tuple[int, dict[str, Any]]:
    status_code, body = _call(client, "POST", SESSIONS, EMPLOYEE)
    assert status_code == 201, body
    session_id = body["data"]["id"]
    return _call(client, "POST", f"{SESSIONS}/{session_id}/messages", EMPLOYEE, json={"question": question})


def _rows(db_server: DbServer, sql: str, params: tuple[object, ...] = (), tenant: str = "minhlong") -> list[Any]:
    with psycopg.connect(db_server.tenant_conninfo(tenant, f"tenant_{tenant}")) as connection:
        return connection.execute(sql, params).fetchall()


def _chat_model(context: AppContext) -> FakeChatProvider:
    assert isinstance(context.chat_model, FakeChatProvider)
    return context.chat_model


def _store_revoked_key(context: AppContext) -> None:
    """Cài sẵn một khoá riêng mà dịch vụ từ chối — như khoá lưu lúc còn dùng được rồi bị nhà cung cấp thu hồi. Đi
    thẳng vào chỗ cất khoá vì lệnh lưu khoá không nhận khoá bị từ chối."""
    context.org.put_llm_key("minhlong", encrypt_text(BAD_KEY, context.settings.aes_key))
    context.models.forget("minhlong")


def _embedder(context: AppContext) -> FakeEmbeddingProvider:
    assert isinstance(context.embedder, FakeEmbeddingProvider)
    return context.embedder


def test_xem_khoa_chi_dang_che(client: TestClient, library: Library) -> None:
    """Minh Long dùng khoá nền tảng; Đại Việt có khoá riêng — chỉ thấy 4 ký tự đầu, 4 ký tự cuối kèm mốc lưu."""
    assert library.documents
    assert _call(client, "GET", CONFIG) == (
        200,
        {"success": True, "data": {"mode": "PLATFORM_KEY", "maskedKey": None, "updatedAt": None}, "meta": None,
         "error": None},
    )  # fmt: skip
    status_code, body = _call(client, "GET", CONFIG, tenant="daiviet")
    assert status_code == 200, body
    assert body["data"] == {
        "mode": "TENANT_KEY",
        "maskedKey": "AIza••••••••••••-000",
        "updatedAt": "2026-10-20T03:00:00Z",
    }


def test_trang_khoa_va_muc_dung_can_quyen_quan_ly_kho(client: TestClient) -> None:
    """Nhân viên không quản lý kho → 403 ở cả năm điểm cuối; người biên tập tri thức vào được; doanh nghiệp tắt trợ lý →
    403 "gói không bao gồm mô-đun Trợ lý ảo"."""
    for method, path, extra in (
        ("GET", CONFIG, {}),
        ("PUT", CONFIG, {"json": {"apiKey": GOOD_KEY}}),
        ("DELETE", CONFIG, {}),
        ("POST", f"{CONFIG}/test", {"json": {}}),
        ("GET", USAGE, {}),
    ):
        status_code, body = _call(client, method, path, EMPLOYEE, **extra)
        assert (status_code, body["error"]["code"]) == (403, "MSG-30"), (method, path)
    assert _call(client, "GET", USAGE, EDITOR)[0] == 200
    status_code, body = _call(client, "GET", CONFIG, tenant="anphat")
    assert (status_code, body["error"]["code"]) == (403, "MSG-31")
    assert stub_app.LLM_KEY_OVERRIDES == {}


@pytest.mark.parametrize(
    ("api_key", "field_message"),
    [
        ("AIzaNgan", "Cần ít nhất 20 ký tự."),
        ("AIza khoa co khoang trang 000000", "Không được chứa khoảng trắng."),
        ("A" * 341, "Tối đa 340 ký tự."),
    ],
)
def test_luu_khoa_sai_dang_bi_tu_choi(client: TestClient, api_key: str, field_message: str) -> None:
    """Khoá ngắn, có khoảng trắng hay quá dài → 400 kèm lỗi ô `apiKey`; không lưu, không ghi nhật ký."""
    status_code, body = _call(client, "PUT", CONFIG, json={"apiKey": api_key})
    assert (status_code, body["error"]["code"]) == (400, "MSG-58")
    assert body["error"]["fields"] == [{"key": "apiKey", "message": field_message}]
    assert stub_app.LLM_KEY_OVERRIDES == {}
    assert _audit() == []


def test_luu_doi_go_khoa_rieng(client: TestClient, db_server: DbServer, library: Library) -> None:
    """Lưu khoá → trả bản che, nhật ký "Đặt" không chứa khoá, câu hỏi kế tiếp không trừ lượt và ghi nguồn khoá riêng;
    lưu khoá khác → nhật ký "Đổi"; gỡ → khoá nền tảng, nhật ký "Gỡ", câu hỏi lại trừ lượt; gỡ khi không có khoá thì
    không ghi nhật ký."""
    assert library.documents
    status_code, body = _call(client, "PUT", CONFIG, json={"apiKey": f"  {GOOD_KEY}  "})
    assert status_code == 200, body
    assert body["data"]["mode"] == "TENANT_KEY"
    assert body["data"]["maskedKey"] == "AIza••••••••••••0000"
    assert _call(client, "GET", CONFIG)[1]["data"]["maskedKey"] == "AIza••••••••••••0000"
    first = _audit()[-1]
    assert (first.action, first.actor_user_id, first.detail) == (
        "LLM_KEY_CHANGE",
        ADMIN,
        "Đặt khoá riêng của dịch vụ mô hình ngôn ngữ",
    )
    assert GOOD_KEY not in first.model_dump_json()

    used_before = _used(client)
    status_code, body = _ask(client)
    assert status_code == 200, body
    assert body["data"]["answer"]["answerKind"] == "SOURCED"
    assert _used(client) == used_before
    question_id = body["data"]["question"]["id"]
    sources = _rows(
        db_server, "SELECT DISTINCT key_source FROM llm_usage_logs WHERE chat_message_id = %s", (question_id,)
    )
    assert sources == [("TENANT_KEY",)]

    _call(client, "PUT", CONFIG, json={"apiKey": OTHER_GOOD_KEY})
    assert _audit()[-1].detail == "Đổi khoá riêng của dịch vụ mô hình ngôn ngữ"
    status_code, body = _call(client, "DELETE", CONFIG)
    assert (status_code, body["data"]) == (200, {"mode": "PLATFORM_KEY", "maskedKey": None, "updatedAt": None})
    assert _audit()[-1].detail == "Gỡ khoá riêng — quay về khoá của nền tảng"
    assert _ask(client)[0] == 200
    assert _used(client) == used_before + 1

    log_count = len(_audit())
    assert _call(client, "DELETE", CONFIG)[0] == 200
    assert len(_audit()) == log_count


def test_khoa_rieng_bi_tu_choi_khong_lui_ve_khoa_nen_tang(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Khoá riêng bị dịch vụ từ chối → 503 "trợ lý không trả lời được", không trừ lượt, mô hình của nền tảng không được
    gọi, nhật ký "khoá bị từ chối" do hệ thống ghi (không người thao tác) — hỏi lần nữa không ghi thêm dòng nào."""
    assert library.documents
    _store_revoked_key(context)
    used_before = _used(client)
    platform_calls = (_chat_model(context).calls, _embedder(context).calls)

    for _ in range(2):
        status_code, body = _ask(client)
        assert (status_code, body["error"]["code"]) == (503, "MSG-57")
    assert _used(client) == used_before
    assert (_chat_model(context).calls, _embedder(context).calls) == platform_calls
    rejected = [entry for entry in _audit() if entry.action == "LLM_KEY_INVALID"]
    assert len(rejected) == 1
    assert (rejected[0].actor_user_id, rejected[0].ip_address) == (None, None)


def test_thu_khoa(client: TestClient, context: AppContext, db_server: DbServer) -> None:
    """Khoá vừa nhập hợp lệ → hợp lệ kèm thời gian phản hồi, không được lưu; khoá sai → không hợp lệ, không ghi nhật
    ký; không nhập mà chưa lưu khoá → 400; khoá đang lưu bị từ chối → không hợp lệ và ghi nhật ký kèm người thử; mỗi
    lần thử một dòng nhật ký mức dùng."""
    tests_before = _rows(db_server, "SELECT COUNT(*) FROM llm_usage_logs WHERE operation = 'KEY_TEST'")[0][0]
    status_code, body = _call(client, "POST", f"{CONFIG}/test", json={"apiKey": GOOD_KEY})
    assert status_code == 200, body
    assert body["data"]["valid"] is True
    assert isinstance(body["data"]["latencyMs"], int)
    assert _call(client, "GET", CONFIG)[1]["data"]["mode"] == "PLATFORM_KEY"

    assert _call(client, "POST", f"{CONFIG}/test", json={"apiKey": BAD_KEY})[1]["data"] == {
        "valid": False,
        "latencyMs": None,
        "quotaExhausted": False,
        "retryAt": None,
    }
    assert _audit() == []
    status_code, body = _call(client, "POST", f"{CONFIG}/test", json={})
    assert (status_code, body["error"]["fields"]) == (
        400,
        [{"key": "apiKey", "message": "Chưa có khoá riêng nào được lưu — nhập khoá để thử."}],
    )

    _store_revoked_key(context)
    response = client.post(
        f"{CONFIG}/test", json={}, headers={**bearer("minhlong", ADMIN), "X-Forwarded-For": "203.113.10.5, 10.0.0.1"}
    )
    assert response.json()["data"] == {"valid": False, "latencyMs": None, "quotaExhausted": False, "retryAt": None}
    rejected = _audit()[-1]
    assert (rejected.action, rejected.actor_user_id, rejected.ip_address) == ("LLM_KEY_INVALID", ADMIN, "203.113.10.5")
    tests_after = _rows(db_server, "SELECT COUNT(*) FROM llm_usage_logs WHERE operation = 'KEY_TEST'")[0][0]
    assert tests_after == tests_before + 3
    key_sources = _rows(db_server, "SELECT DISTINCT key_source FROM llm_usage_logs WHERE operation = 'KEY_TEST'")
    assert key_sources == [("TENANT_KEY",)]


def test_thu_khoa_khi_dich_vu_tam_loi(client: TestClient, context: AppContext) -> None:
    """Dịch vụ tạm không trả lời khi thử khoá → 503: chưa biết khoá đúng hay sai nên không báo "không hợp lệ"."""
    _embedder(context).fail_next(LlmTemporaryError("quá tải"))
    status_code, body = _call(client, "POST", f"{CONFIG}/test", json={"apiKey": GOOD_KEY})
    assert (status_code, body["error"]["code"]) == (503, "MSG-57")


def test_thu_khoa_het_han_muc_bao_khoa_dung_kem_gio_goi_lai(
    client: TestClient, context: AppContext, db_server: DbServer
) -> None:
    """Dịch vụ báo hết hạn mức khi thử khoá → khoá vẫn đúng: "hợp lệ nhưng hết hạn mức" kèm mốc dịch vụ hẹn (không hẹn
    thì không có mốc), không phải 503 "dịch vụ không phản hồi"; nhật ký mức dùng ghi lượt thử là bị giới hạn."""
    before = datetime.now(UTC)
    wait = timedelta(hours=3)
    _embedder(context).fail_next(LlmTemporaryError("429", rate_limited=True, daily_quota=True, retry_after=wait))
    status_code, body = _call(client, "POST", f"{CONFIG}/test", json={"apiKey": GOOD_KEY})
    assert status_code == 200, body
    assert (body["data"]["valid"], body["data"]["latencyMs"], body["data"]["quotaExhausted"]) == (True, None, True)
    retry_at = datetime.fromisoformat(body["data"]["retryAt"])
    assert before + wait <= retry_at <= datetime.now(UTC) + wait

    _embedder(context).fail_next(LlmTemporaryError("429", rate_limited=True))
    data = _call(client, "POST", f"{CONFIG}/test", json={"apiKey": GOOD_KEY})[1]["data"]
    assert (data["quotaExhausted"], data["retryAt"]) == (True, None)
    results = _rows(
        db_server, "SELECT result FROM llm_usage_logs WHERE operation = 'KEY_TEST' ORDER BY id DESC LIMIT 2"
    )
    assert results == [("RATE_LIMITED",), ("RATE_LIMITED",)]


def test_danh_chi_muc_bang_khoa_rieng(
    client: TestClient, context: AppContext, db_server: DbServer, built_files: BuiltFiles, library: Library
) -> None:
    """Có khoá riêng thì tài liệu tải lên sau đó nhúng bằng khoá riêng; khoá riêng bị từ chối thì tệp chờ thử lại và
    nhật ký hoạt động ghi khoá bị từ chối."""
    assert library.documents
    document = next(item for item in load_manifest().documents_of("minhlong") if item.key == "huong-dan-email")
    _call(client, "PUT", CONFIG, json={"apiKey": GOOD_KEY})
    good_id = upload(client, built_files, document)
    context.indexing.drain("minhlong")
    good_sources = _rows(
        db_server,
        """SELECT DISTINCT l.key_source FROM llm_usage_logs l JOIN knowledge_files f ON f.id = l.file_id
           WHERE f.document_id = %s""",
        (good_id,),
    )
    assert good_sources == [("TENANT_KEY",)]

    _store_revoked_key(context)
    bad_id = upload(client, built_files, document)
    context.indexing.drain("minhlong")
    status = _rows(db_server, "SELECT status, attempt_count FROM knowledge_files WHERE document_id = %s", (bad_id,))
    assert status == [("UPLOADED", 1)]
    assert [entry.action for entry in _audit()].count("LLM_KEY_INVALID") == 1


def test_muc_dung_thang_hien_tai(client: TestClient, context: AppContext, library: Library) -> None:
    """Tháng hiện tại: lượt đã tính hạn mức từ bộ đếm của nền tảng, số đoạn và tài liệu theo trạng thái của kho, mỗi
    ngày tới hôm nay một dòng; hỏi một câu thì lượt hỏi hôm nay và token tăng."""
    assert library.documents
    status_code, body = _call(client, "GET", USAGE)
    assert status_code == 200, body
    usage = body["data"]
    today = date.today()
    assert usage["month"] == today.strftime("%Y-%m")
    assert (usage["hasData"], usage["keyMode"], usage["packageName"]) == (True, "PLATFORM_KEY", "Nâng cao")
    assert (usage["aiCallUsed"], usage["aiCallLimit"]) == (243, 500)
    assert usage["months"] == sorted(usage["months"], reverse=True)
    summary = _call(client, "GET", "/api/t/knowledge/documents")[1]["meta"]["summary"]
    assert usage["chunkUsed"] == summary["chunkUsed"]
    assert (usage["documentTotal"], usage["documentIndexed"], usage["documentFailed"]) == (
        summary["total"],
        summary["indexed"],
        summary["failed"],
    )
    assert usage["knowledgeStorageMb"] > 0
    assert [day["date"] for day in usage["daily"]][-1] == today.isoformat()
    assert len(usage["daily"]) == today.day
    assert usage["platformDailyLimitReached"] is False

    calls_today = usage["daily"][-1]["calls"]
    assert _ask(client)[0] == 200
    after = _call(client, "GET", USAGE)[1]["data"]
    assert after["daily"][-1]["calls"] == calls_today + 1
    assert after["aiCallUsed"] == 244
    assert after["tokenTotal"] > usage["tokenTotal"]
    assert after["tokenAveragePerCall"] > 0


def test_muc_dung_thang_khac_va_thang_sai(client: TestClient) -> None:
    """Tháng chưa có số liệu → `hasData` false, không có dòng theo ngày; tháng sai dạng hay ở tương lai → 400 kèm lỗi ô
    `month`."""
    status_code, body = _call(client, "GET", USAGE, params={"month": "2001-01"})
    assert status_code == 200, body
    assert (body["data"]["hasData"], body["data"]["daily"], body["data"]["resetDate"]) == (False, [], "2001-02-01")
    for month, message in (("2026-13", "Tháng phải có dạng yyyy-MM."), ("2999-01", "Không xem được tháng chưa tới.")):
        status_code, body = _call(client, "GET", USAGE, params={"month": month})
        assert (status_code, body["error"]["fields"]) == (400, [{"key": "month", "message": message}])


def test_tai_lieu_lien_quan_theo_mau_don(client: TestClient, context: AppContext, library: Library) -> None:
    """Mẫu đơn xin nghỉ phép → tối đa 3 tài liệu khác nhau, có quy chế nghỉ phép, đủ trường đoạn trích; không tính lượt;
    mở lại không nhúng lại (véc-tơ đệm)."""
    used_before = _used(client)
    embed_calls = _embedder(context).calls
    status_code, body = _call(client, "GET", RELATED, EMPLOYEE, params={"formId": LEAVE_FORM_ID})
    assert status_code == 200, body
    excerpts = body["data"]
    assert 1 <= len(excerpts) <= 3
    document_ids = [item["documentId"] for item in excerpts]
    assert len(set(document_ids)) == len(document_ids)
    assert library.document_id("minhlong", "quy-che-nghi-phep") in document_ids
    assert set(excerpts[0]) == {
        "documentId", "docName", "fileType", "fileGeneration", "chunkSeq", "position", "page", "excerpt", "highlight",
    }  # fmt: skip
    assert _embedder(context).calls == embed_calls + 1
    assert _call(client, "GET", RELATED, EMPLOYEE, params={"formId": LEAVE_FORM_ID})[1]["data"] == excerpts
    assert _embedder(context).calls == embed_calls + 1
    assert _used(client) == used_before


def test_tai_lieu_lien_quan_theo_don_va_cac_loi(client: TestClient, library: Library) -> None:
    """Đơn của chính mình → có kết quả; đơn người khác, mẫu đơn không có → 404; thiếu hay thừa tham số → 400; doanh
    nghiệp tắt trợ lý → 403."""
    assert library.documents
    status_code, body = _call(client, "GET", RELATED, EMPLOYEE, params={"ticketId": OWN_TICKET_ID})
    assert status_code == 200, body
    assert body["data"]
    for params in ({"ticketId": OTHER_TICKET_ID}, {"formId": 9999}):
        status_code, body = _call(client, "GET", RELATED, EMPLOYEE, params=params)
        assert (status_code, body["error"]["code"]) == (404, "MSG-32"), params
    for params in ({}, {"formId": LEAVE_FORM_ID, "ticketId": OWN_TICKET_ID}):
        status_code, body = _call(client, "GET", RELATED, EMPLOYEE, params=params)
        assert (status_code, body["error"]["code"]) == (400, "MSG-58"), params
    status_code, body = _call(client, "GET", RELATED, tenant="anphat", params={"formId": LEAVE_FORM_ID})
    assert (status_code, body["error"]["code"]) == (403, "MSG-31")


def test_tai_lieu_lien_quan_chi_trong_pham_vi_doc(client: TestClient, library: Library) -> None:
    """Mọi người dùng đang hoạt động của Minh Long, mọi mẫu đơn: không tài liệu nào ngoài phạm vi đọc của người hỏi.
    Tài liệu tra theo tên — ca đánh chỉ mục bằng khoá riêng tải thêm bản sao của một tài liệu hư cấu."""
    seed = load_seed()
    manifest = load_manifest()
    by_name = {
        document_title(manifest, item): item for (code, _), item in library.documents.items() if code == "minhlong"
    }
    checked = 0
    for user in seed.tenants["minhlong"].users:
        if user.status != "ACTIVE" or user.must_change_password:
            continue
        for form_id in (11, 12, 13, 14):
            status_code, body = _call(client, "GET", RELATED, user.id, params={"formId": form_id})
            if status_code == 403:
                continue  # người không có quyền hỏi trợ lý
            assert status_code == 200, body
            for item in body["data"]:
                document = by_name[item["docName"]]
                assert can_read(seed, document, user.id), (user.id, form_id, document.key)
                checked += 1
    assert checked > 0
