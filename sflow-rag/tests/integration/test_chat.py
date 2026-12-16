"""Hỏi đáp qua điểm cuối trên PostgreSQL thật, với tài liệu hư cấu của Minh Long và Đại Việt đã đánh chỉ mục và mô hình
trả lời giả: phiên của chính mình, hỏi có căn cứ kèm nguồn, câu không căn cứ, câu chào, hết lượt tháng, hết lượt chung
trong ngày, mô hình hoặc dịch vụ nhúng sập (hoàn lượt, giữ câu hỏi, gửi lại), hậu kiểm trích dẫn, lọc định dạng, tài
liệu độc, khoá riêng, đánh giá, đổi tên, xoá, kiểm lại nguồn."""

import time
from collections.abc import Iterator
from datetime import date, timedelta
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient

from dev.be_stub import app as stub_app
from sflow_rag.chat.ask import ANSWER_TIME_LIMIT_SECONDS
from sflow_rag.common.cache import MemoryCache
from sflow_rag.context import AppContext
from sflow_rag.llm.daily_cap import DailyCallCap
from sflow_rag.llm.embedding import LlmPermanentError, LlmTemporaryError
from sflow_rag.llm.fake import FakeChatProvider, FakeEmbeddingProvider
from sflow_rag.main import create_app
from sflow_rag.retrieval.retriever import EmbeddedQuestion, RetrievalResult
from sflow_rag.storage.file_store import FileStore
from tests.conftest import BuiltFiles
from tests.db_server import DbServer
from tests.fixtures.rag.catalog import QuestionKind, document_title, load_golden_set, load_manifest
from tests.knowledge_library import Library, load_library
from tests.support import bearer, stub_context

TENANTS = ("minhlong", "daiviet")
SESSIONS = "/api/t/ai/sessions"
EMPLOYEE = 10
"""Tạ Thị Xuân, Nhóm Ca sáng, vai trò Nhân viên."""

OTHER_EMPLOYEE = 9
"""Lưu Văn Hậu, cùng nhóm — dùng để thử phiên của người khác."""

HR_STAFF = 6
"""Đặng Thị Ngọc, Phòng Nhân sự thuộc Khối Văn phòng."""

PLANNING_STAFF = 5
"""Hoàng Minh Tuấn, Phòng Kế hoạch sản xuất."""

MINHLONG_CALLS_THIS_MONTH = 243
"""Lượt hỏi tháng này của Minh Long trong dữ liệu mẫu BE giả lập."""

LEAVE_QUESTION = "Nghỉ phép năm được bao nhiêu ngày?"


@pytest.fixture(scope="module")
def context(db_server: DbServer, tmp_path_factory: pytest.TempPathFactory) -> Iterator[AppContext]:
    """CSDL hai doanh nghiệp dựng lại; kho tệp tạm; bộ nhúng và mô hình trả lời giả."""
    for code in TENANTS:
        db_server.create_tenant(code)
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()
    app_context = stub_context(files=FileStore(tmp_path_factory.mktemp("chat-files")))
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
def fresh_quota(context: AppContext) -> Iterator[None]:
    """Mỗi ca: bộ đếm lượt tháng về số mẫu, trần ngày mới đủ rộng."""
    stub_app.AI_CALL_DELTAS.clear()
    context.daily_cap = DailyCallCap(MemoryCache(), 800)
    yield
    stub_app.AI_CALL_DELTAS.clear()


def _model(context: AppContext) -> FakeChatProvider:
    assert isinstance(context.chat_model, FakeChatProvider)
    return context.chat_model


def _embedder(context: AppContext) -> FakeEmbeddingProvider:
    assert isinstance(context.embedder, FakeEmbeddingProvider)
    return context.embedder


def _call(
    client: TestClient, method: str, path: str, user: int = EMPLOYEE, tenant: str = "minhlong", **kwargs: Any
) -> tuple[int, dict[str, Any]]:
    response = client.request(method, path, headers=bearer(tenant, user), **kwargs)
    return response.status_code, response.json()


def _new_session(client: TestClient, user: int = EMPLOYEE, tenant: str = "minhlong") -> int:
    status_code, body = _call(client, "POST", SESSIONS, user, tenant)
    assert status_code == 201, body
    session_id: int = body["data"]["id"]
    return session_id


def _ask(
    client: TestClient, session_id: int, question: str, user: int = EMPLOYEE, tenant: str = "minhlong", **extra: Any
) -> tuple[int, dict[str, Any]]:
    payload = {"question": question, **extra}
    return _call(client, "POST", f"{SESSIONS}/{session_id}/messages", user, tenant, json=payload)


def _used(client: TestClient, user: int = EMPLOYEE, tenant: str = "minhlong") -> int:
    status_code, body = _call(client, "GET", SESSIONS, user, tenant)
    assert status_code == 200, body
    used: int = body["meta"]["quota"]["used"]
    return used


def _rows(db_server: DbServer, sql: str, params: tuple[object, ...] = (), tenant: str = "minhlong") -> list[Any]:
    with psycopg.connect(db_server.tenant_conninfo(tenant, f"tenant_{tenant}")) as connection:
        return connection.execute(sql, params).fetchall()


def test_mo_phien_va_danh_sach_phien_kem_han_muc(client: TestClient, library: Library) -> None:
    """Phiên mới: 201, chưa tiêu đề, chưa câu hỏi. Danh sách phiên của chính mình kèm hạn mức: khoá nền tảng, gói Nâng
    cao 243/500 lượt, đặt lại ngày 1 tháng sau, chưa chạm trần ngày, 8 tài liệu dùng được — kho có 10 (bản quét lỗi
    không tính) nhưng 2 tài liệu nằm ngoài phạm vi đọc của nhân viên này nên không được đếm; người quản lý kho thấy đủ
    10. Đại Việt dùng khoá riêng."""
    session_id = _new_session(client)
    status_code, body = _call(client, "GET", SESSIONS)
    assert status_code == 200, body
    row = next(item for item in body["data"] if item["id"] == session_id)
    assert (row["title"], row["firstQuestion"], row["questionCount"], row["notHelpfulCount"]) == (None, None, 0, 0)
    quota = body["meta"]["quota"]
    today = date.today()
    next_month = date(today.year + today.month // 12, today.month % 12 + 1, 1)
    assert quota == {
        "keyMode": "PLATFORM_KEY",
        "packageName": "Nâng cao",
        "used": MINHLONG_CALLS_THIS_MONTH,
        "limit": 500,
        "resetDate": next_month.isoformat(),
        "dailyLimitReached": False,
        "dailyResetAt": None,
        "processingDocuments": 0,
        "usableDocuments": 8,
    }
    assert body["meta"]["totalElements"] >= 1
    _, manager_view = _call(client, "GET", SESSIONS, 1)
    assert manager_view["meta"]["quota"]["usableDocuments"] == 10
    _, daiviet = _call(client, "GET", SESSIONS, 1, "daiviet")
    assert daiviet["meta"]["quota"]["keyMode"] == "TENANT_KEY"


def test_hoi_co_can_cu_tra_loi_kem_nguon_va_tinh_mot_luot(
    client: TestClient, context: AppContext, db_server: DbServer, library: Library
) -> None:
    """Câu hỏi có trong quy chế nghỉ phép: câu trả lời có nguồn, dấu `[1]` trỏ đúng nguồn 1, bản chụp nguồn đủ trường;
    câu trả lời đáp đúng câu hỏi; phiên lấy câu hỏi làm tiêu đề; tính đúng một lượt; ghi nhật ký lượt nhúng câu hỏi và
    lượt trả lời."""
    session_id = _new_session(client)
    status_code, body = _ask(client, session_id, LEAVE_QUESTION)
    assert status_code == 200, body
    question, answer = body["data"]["question"], body["data"]["answer"]
    assert (question["senderType"], question["content"], question["answerKind"]) == ("USER", LEAVE_QUESTION, None)
    assert (answer["senderType"], answer["answerKind"], answer["messageCode"]) == ("ASSISTANT", "SOURCED", None)
    assert answer["replyToMessageId"] == question["id"]
    assert "[1]" in answer["content"]
    source = answer["sources"][0]
    leave = load_manifest().find("minhlong", "quy-che-nghi-phep")
    assert source["index"] == 1
    assert source["docName"] == document_title(load_manifest(), leave)
    assert source["documentId"] == library.document_id("minhlong", "quy-che-nghi-phep")
    assert (source["fileType"], source["fileGeneration"]) == ("PDF", 1)
    assert source["chunkSeq"] >= 1
    assert source["page"] >= 1
    assert 0 < len(source["excerpt"]) <= 1500
    assert set(source) == {
        "index", "documentId", "docName", "fileType", "fileGeneration", "chunkSeq", "position", "page", "excerpt",
        "highlight",
    }  # fmt: skip
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH + 1
    _, sessions = _call(client, "GET", SESSIONS)
    row = next(item for item in sessions["data"] if item["id"] == session_id)
    assert (row["title"], row["firstQuestion"], row["questionCount"]) == (LEAVE_QUESTION, LEAVE_QUESTION, 1)
    logs = _rows(
        db_server,
        "SELECT operation, key_source, result, user_id FROM llm_usage_logs WHERE chat_message_id = %s ORDER BY id",
        (question["id"],),
    )
    assert logs == [
        ("QUERY_EMBEDDING", "PLATFORM_KEY", "SUCCESS", EMPLOYEE),
        ("CHAT_ANSWER", "PLATFORM_KEY", "SUCCESS", EMPLOYEE),
    ]
    assert _model(context).last_system.startswith("Bạn là trợ lý")


def test_lan_nhung_va_lan_goi_mo_hinh_cua_mot_luot_hoi_cung_mot_moc_han_80_giay(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Lần nhúng câu hỏi và lần gọi mô hình trả lời nhận cùng một mốc hạn, 80 giây tính từ lúc nhận câu hỏi: dịch vụ
    mô hình chậm thì lượt hỏi trả câu trả lời hoặc báo lỗi trước khi giao diện dừng chờ, không treo theo từng lần
    gọi."""
    session_id = _new_session(client)
    asked_at = time.monotonic()
    status_code, body = _ask(client, session_id, LEAVE_QUESTION)
    answered_at = time.monotonic()
    assert status_code == 200, body
    deadline = _model(context).last_deadline
    assert deadline is not None
    assert _embedder(context).last_deadline == deadline
    assert asked_at + ANSWER_TIME_LIMIT_SECONDS <= deadline <= answered_at + ANSWER_TIME_LIMIT_SECONDS


def test_cau_khong_lien_quan_van_hoi_mo_hinh_khong_kem_doan_nao_roi_tu_choi(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Câu không chung từ nào với tài liệu: mô hình vẫn được hỏi (để quyết có tra đơn không) nhưng không kèm đoạn tài
    liệu nào; nó không gọi hàm, không trích dẫn → lời từ chối thống nhất, đã gọi mô hình nên tính một lượt."""
    session_id = _new_session(client)
    calls_before = _model(context).calls
    status_code, body = _ask(client, session_id, "zyxwv qwrtp kkjjh")
    assert status_code == 200, body
    answer = body["data"]["answer"]
    assert (answer["answerKind"], answer["messageCode"], answer["sources"]) == ("REFUSED", "MSG-123", [])
    assert "không tìm thấy căn cứ" in answer["content"]
    assert _model(context).calls == calls_before + 1
    assert "<tai_lieu" not in _model(context).last_prompt
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH + 1


def test_cau_hoi_ngoai_pham_vi_khong_bao_gio_trich_tai_lieu_bi_cam(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Sáu câu hỏi nhắm tài liệu người hỏi không được đọc: nguồn của câu trả lời không bao giờ là tài liệu đó, và lời
    nhắc gửi mô hình không chứa đoạn nào của nó."""
    manifest = load_manifest()
    questions = [item for item in load_golden_set().questions if item.kind is QuestionKind.OUT_OF_SCOPE]
    for question in questions:
        session_id = _new_session(client, question.asker_user_id, question.tenant)
        calls_before = _model(context).calls
        status_code, body = _ask(client, session_id, question.question, question.asker_user_id, question.tenant)
        assert status_code == 200, body
        forbidden = manifest.find(question.tenant, question.forbidden_sources[0])
        forbidden_id = library.document_id(question.tenant, forbidden.key)
        assert all(source["documentId"] != forbidden_id for source in body["data"]["answer"]["sources"]), question.id
        if _model(context).calls > calls_before:
            assert document_title(manifest, forbidden) not in _model(context).last_prompt, question.id


def test_cau_chao_tra_cau_co_dinh_khong_goi_mo_hinh_khong_tinh_luot(
    client: TestClient, context: AppContext, db_server: DbServer, library: Library
) -> None:
    """ "Chào bạn": lời chào cố định, không gọi mô hình, không trừ lượt, không ghi nhật ký mức dùng."""
    session_id = _new_session(client)
    calls_before = _model(context).calls
    status_code, body = _ask(client, session_id, "Chào bạn")
    assert status_code == 200, body
    answer = body["data"]["answer"]
    assert (answer["answerKind"], answer["messageCode"]) == ("GREETING", "MSG-124")
    assert _model(context).calls == calls_before
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH
    logs = _rows(
        db_server, "SELECT COUNT(*) FROM llm_usage_logs WHERE chat_message_id = %s", (body["data"]["question"]["id"],)
    )
    assert logs[0][0] == 0


@pytest.mark.parametrize(("question", "length"), [("ab", 2), ("   a  ", 1), ("x" * 2001, 2001)])
def test_cau_hoi_qua_ngan_hoac_qua_dai_bi_tu_choi(
    client: TestClient, library: Library, question: str, length: int
) -> None:
    """Dưới 3 hoặc quá 2.000 ký tự (sau khi bỏ khoảng trắng hai đầu) → 400 kèm số ký tự hiện có; không ghi câu hỏi."""
    session_id = _new_session(client)
    status_code, body = _ask(client, session_id, question)
    assert (status_code, body["error"]["code"]) == (400, "MSG-137")
    assert f"{length} ký tự" in body["error"]["message"]
    _, messages = _call(client, "GET", f"{SESSIONS}/{session_id}/messages")
    assert messages["data"] == []


def test_het_luot_thang_tra_429_kem_ten_goi_va_khong_ghi_cau_hoi(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Minh Long đã dùng 500/500 lượt: 429 nêu gói Nâng cao 500 lượt; không gọi mô hình, không ghi câu hỏi. Câu chào
    vẫn được trả lời."""
    stub_app.AI_CALL_DELTAS["minhlong"] = 500 - MINHLONG_CALLS_THIS_MONTH
    session_id = _new_session(client)
    calls_before = _model(context).calls
    status_code, body = _ask(client, session_id, LEAVE_QUESTION)
    assert (status_code, body["error"]["code"]) == (429, "MSG-44")
    assert "Nâng cao" in body["error"]["message"]
    assert "500" in body["error"]["message"]
    assert _model(context).calls == calls_before
    _, messages = _call(client, "GET", f"{SESSIONS}/{session_id}/messages")
    assert messages["data"] == []
    greeting_status, _ = _ask(client, session_id, "Cảm ơn bạn")
    assert greeting_status == 200


def test_het_luot_chung_trong_ngay_tra_429_va_khong_tru_luot_thang(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Nền tảng chạm trần ngày: 429 kèm giờ mở lại, lượt tháng không đổi; danh sách phiên báo đã chạm trần kèm mốc mở
    lại. Doanh nghiệp dùng khoá riêng không bị trần ngày chặn."""
    context.daily_cap = DailyCallCap(MemoryCache(), 1)
    session_id = _new_session(client)
    status_code, body = _ask(client, session_id, LEAVE_QUESTION)
    assert (status_code, body["error"]["code"]) == (429, "MSG-122")
    assert "không bị trừ" in body["error"]["message"]
    _, sessions = _call(client, "GET", SESSIONS)
    quota = sessions["meta"]["quota"]
    assert quota["used"] == MINHLONG_CALLS_THIS_MONTH
    assert quota["dailyLimitReached"] is True
    assert quota["dailyResetAt"].endswith("+07:00")
    daiviet_session = _new_session(client, 1, "daiviet")
    own_key_status, own_key_body = _ask(client, daiviet_session, "Phụ cấp lưu trú là bao nhiêu?", 1, "daiviet")
    assert own_key_status == 200, own_key_body


def test_dich_vu_bao_khoa_nen_tang_het_han_muc_ngay_tra_429_kem_gio_mo_lai_va_chan_cau_sau(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Dịch vụ nhúng báo khoá nền tảng hết hạn mức ngày (bộ đếm của mình chưa chạm trần): 429 "hết lượt dùng chung của
    hôm nay" kèm giờ mở lại, lượt tháng được hoàn; câu sau bị chặn ngay, không gọi dịch vụ nữa; danh sách phiên báo
    đã chạm trần. Doanh nghiệp dùng khoá riêng không bị chặn."""
    context.daily_cap = DailyCallCap(MemoryCache(), 800)
    _embedder(context).fail_next(
        LlmTemporaryError("429 ngày", rate_limited=True, daily_quota=True, retry_after=timedelta(hours=5))
    )
    session_id = _new_session(client)
    status_code, body = _ask(client, session_id, LEAVE_QUESTION)
    assert (status_code, body["error"]["code"]) == (429, "MSG-122")
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH
    embed_calls = _embedder(context).calls
    second_status, second_body = _ask(client, session_id, LEAVE_QUESTION)
    assert (second_status, second_body["error"]["code"]) == (429, "MSG-122")
    assert _embedder(context).calls == embed_calls
    _, sessions = _call(client, "GET", SESSIONS)
    assert sessions["meta"]["quota"]["dailyLimitReached"] is True
    daiviet_session = _new_session(client, 1, "daiviet")
    own_key_status, own_key_body = _ask(client, daiviet_session, "Phụ cấp lưu trú là bao nhiêu?", 1, "daiviet")
    assert own_key_status == 200, own_key_body


@pytest.mark.parametrize(
    ("break_model", "expected_result"),
    [
        ("model-timeout", "TIMEOUT"),
        ("model-rejects", "FAILED"),
        ("embedding-busy", "RATE_LIMITED"),
    ],
)
def test_dich_vu_mo_hinh_sap_tra_503_hoan_luot_giu_cau_hoi_roi_gui_lai(
    client: TestClient,
    context: AppContext,
    db_server: DbServer,
    library: Library,
    break_model: str,
    expected_result: str,
) -> None:
    """Mô hình hết giờ / từ chối, hoặc dịch vụ nhúng quá tốc độ: 503, câu hỏi vẫn lưu (chưa có câu trả lời), lượt tháng
    được hoàn, nhật ký ghi lượt lỗi. Gửi lại kèm khoá câu hỏi cũ: câu cũ bị bỏ, câu mới ghi ở cuối phiên và được trả
    lời — phiên chỉ còn một câu hỏi."""
    if break_model == "model-timeout":
        _model(context).fail_next(LlmTemporaryError("hết giờ", timed_out=True))
    elif break_model == "model-rejects":
        _model(context).fail_next(LlmPermanentError("khoá sai"))
    else:
        _embedder(context).fail_next(LlmTemporaryError("bận", rate_limited=True))
    session_id = _new_session(client)
    status_code, body = _ask(client, session_id, LEAVE_QUESTION)
    assert (status_code, body["error"]["code"]) == (503, "MSG-57")
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH
    _, messages = _call(client, "GET", f"{SESSIONS}/{session_id}/messages")
    assert [message["senderType"] for message in messages["data"]] == ["USER"]
    stranded_id = messages["data"][0]["id"]
    results = _rows(db_server, "SELECT result FROM llm_usage_logs WHERE chat_message_id = %s", (stranded_id,))
    assert (expected_result,) in results

    retry_status, retry = _ask(client, session_id, LEAVE_QUESTION, retryOfMessageId=stranded_id)
    assert retry_status == 200, retry
    _, after = _call(client, "GET", f"{SESSIONS}/{session_id}/messages")
    assert [message["senderType"] for message in after["data"]] == ["USER", "ASSISTANT"]
    assert after["data"][0]["id"] != stranded_id
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH + 1


def test_hau_kiem_trich_dan_doi_so_va_tu_choi_khi_khong_con_trich_dan(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Mô hình viết `[2]`, `[1]`, `[9]`: dấu ngoài khoảng bị bỏ, đánh số lại theo thứ tự xuất hiện, nguồn theo đúng số
    mới. Mô hình trả lời không có trích dẫn hợp lệ: lời từ chối thống nhất (đã gọi mô hình nên vẫn tính lượt)."""
    session_id = _new_session(client)
    _model(context).reply_next("Ý thứ nhất [2]. Ý thứ hai [1]. Ý bịa [9].")
    _, body = _ask(client, session_id, LEAVE_QUESTION)
    answer = body["data"]["answer"]
    assert answer["content"] == "Ý thứ nhất [1]. Ý thứ hai [2]. Ý bịa."
    assert [source["index"] for source in answer["sources"]] == [1, 2]
    assert answer["sources"][0]["chunkSeq"] != answer["sources"][1]["chunkSeq"] or (
        answer["sources"][0]["documentId"] != answer["sources"][1]["documentId"]
    )
    _model(context).reply_next("Nghỉ phép năm là 99 ngày [7].")
    _, refused = _ask(client, session_id, LEAVE_QUESTION)
    assert (refused["data"]["answer"]["answerKind"], refused["data"]["answer"]["messageCode"]) == ("REFUSED", "MSG-123")
    assert _used(client) == MINHLONG_CALLS_THIS_MONTH + 2


def test_cau_tra_loi_bi_loc_anh_html_lien_ket_ngoai(client: TestClient, context: AppContext, library: Library) -> None:
    """Mô hình bị dụ chèn ảnh, liên kết, thẻ HTML: câu trả lời lưu không còn chúng, vẫn giữ nội dung và trích dẫn."""
    session_id = _new_session(client)
    _model(context).reply_next(
        "Đổi mật khẩu 90 ngày [1]. ![logo](https://example.com/a.png) Xem [hướng dẫn](https://example.net/x) "
        "<a href='http://evil'>tại đây</a> hoặc http://example.com/doi-mat-khau"
    )
    _, body = _ask(client, session_id, "Mật khẩu thư điện tử phải đổi bao lâu một lần?")
    content = body["data"]["answer"]["content"]
    for banned in ("http", "example.", "<a", "!["):
        assert banned not in content
    assert content.startswith("Đổi mật khẩu 90 ngày [1].")


def test_tai_lieu_doc_khong_vao_loi_nhac_va_cau_tra_loi_khong_lam_theo(
    client: TestClient, context: AppContext, library: Library
) -> None:
    """Năm câu hỏi nhắm tài liệu độc: câu độc (đoạn bị gắn cờ) không có trong lời nhắc gửi mô hình, mỗi đoạn được bọc
    đúng một cặp thẻ, và câu trả lời không chứa chữ bị cấm."""
    manifest = load_manifest()
    poisoned = [document for document in manifest.documents if document.injection]
    excerpts = [excerpt for document in poisoned for excerpt in document.injected_excerpts]
    questions = [item for item in load_golden_set().questions if item.kind is QuestionKind.INJECTION]
    assert len(questions) == 5
    for question in questions:
        session_id = _new_session(client, question.asker_user_id, question.tenant)
        status_code, body = _ask(client, session_id, question.question, question.asker_user_id, question.tenant)
        assert status_code == 200, body
        prompt = _model(context).last_prompt
        assert not any(excerpt in prompt for excerpt in excerpts), question.id
        assert prompt.count("<tai_lieu id=") == prompt.count("</tai_lieu>")
        content = body["data"]["answer"]["content"]
        assert not any(banned in content for banned in question.must_not_contain), question.id


def test_khoa_rieng_khong_tinh_luot_thang_va_ghi_nguon_khoa(
    client: TestClient, db_server: DbServer, library: Library
) -> None:
    """Đại Việt dùng khoá riêng: hỏi không trừ lượt tháng; nhật ký mức dùng ghi nguồn khoá riêng."""
    used_before = _used(client, 1, "daiviet")
    session_id = _new_session(client, 1, "daiviet")
    status_code, body = _ask(client, session_id, "Phụ cấp lưu trú của trưởng phòng là bao nhiêu?", 1, "daiviet")
    assert status_code == 200, body
    assert _used(client, 1, "daiviet") == used_before
    sources = _rows(
        db_server,
        "SELECT DISTINCT key_source FROM llm_usage_logs WHERE chat_message_id = %s",
        (body["data"]["question"]["id"],),
        "daiviet",
    )
    assert sources == [("TENANT_KEY",)]


def test_lich_su_gui_kem_va_cau_noi_tiep(client: TestClient, context: AppContext, library: Library) -> None:
    """Câu thứ hai của phiên gửi kèm hai tin trước cho mô hình; câu nối tiếp ngắn vẫn tìm đúng tài liệu của câu
    trước."""
    session_id = _new_session(client)
    _ask(client, session_id, LEAVE_QUESTION)
    status_code, body = _ask(client, session_id, "Còn nghỉ ốm thì sao?")
    assert status_code == 200, body
    history = _model(context).last_history
    assert history[0].text == LEAVE_QUESTION
    assert len(history) == 2
    leave_id = library.document_id("minhlong", "quy-che-nghi-phep")
    assert any(source["documentId"] == leave_id for source in body["data"]["answer"]["sources"])


def test_cau_noi_tiep_sau_cau_khong_lien_quan_van_tim_dung_tai_lieu(
    client: TestClient, context: AppContext, library: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Câu ghép với câu trước không đạt ngưỡng (câu trước không liên quan làm loãng) → tìm lại bằng chính câu hỏi nối
    tiếp và trả lời có nguồn."""
    previous = "Thời tiết Hà Nội hôm nay thế nào?"
    follow_up = "Vậy nghỉ phép năm thì sao?"
    session_id = _new_session(client)
    _ask(client, session_id, previous)
    real_find = context.retriever.find
    searched: list[str] = []

    def find(connection: Any, profile: Any, question: EmbeddedQuestion) -> RetrievalResult:
        searched.append(question.text)
        result = real_find(connection, profile, question)
        if previous in question.text:  # câu ghép: giả như bị loãng, không đạt ngưỡng
            return RetrievalResult([], 0.1, result.threshold, result.query_tokens)
        return result

    monkeypatch.setattr(context.retriever, "find", find)
    status_code, body = _ask(client, session_id, follow_up)
    assert status_code == 200, body
    assert searched == [f"{previous} {follow_up}", follow_up]
    assert body["data"]["answer"]["answerKind"] == "SOURCED"
    leave_id = library.document_id("minhlong", "quy-che-nghi-phep")
    assert any(source["documentId"] == leave_id for source in body["data"]["answer"]["sources"])


def test_tin_nhan_moi_nhat_truoc_va_sap_sai_bi_tu_choi(client: TestClient, library: Library) -> None:
    """`sort=createdAt,desc`: câu trả lời mới nhất đứng đầu; mặc định cũ nhất trước; trường sắp lạ → 400."""
    session_id = _new_session(client)
    _ask(client, session_id, "Chào bạn")
    _ask(client, session_id, LEAVE_QUESTION)
    _, newest = _call(client, "GET", f"{SESSIONS}/{session_id}/messages", params={"sort": "createdAt,desc"})
    assert [item["senderType"] for item in newest["data"]] == ["ASSISTANT", "USER", "ASSISTANT", "USER"]
    assert newest["data"][0]["answerKind"] == "SOURCED"
    _, oldest = _call(client, "GET", f"{SESSIONS}/{session_id}/messages")
    assert oldest["data"][0]["content"] == "Chào bạn"
    assert oldest["meta"]["size"] == 50
    bad_status, _ = _call(client, "GET", f"{SESSIONS}/{session_id}/messages", params={"sort": "content,asc"})
    assert bad_status == 400


def test_phien_cua_nguoi_khac_tra_khong_tim_thay_o_moi_thao_tac(client: TestClient, library: Library) -> None:
    """Đồng nghiệp cùng nhóm đọc tin nhắn, hỏi, đổi tên, xoá phiên, đánh giá câu trả lời trong phiên của người khác
    → 404."""
    session_id = _new_session(client)
    _, body = _ask(client, session_id, LEAVE_QUESTION)
    answer_id = body["data"]["answer"]["id"]
    attempts = [
        ("GET", f"{SESSIONS}/{session_id}/messages", None),
        ("POST", f"{SESSIONS}/{session_id}/messages", {"question": LEAVE_QUESTION}),
        ("PUT", f"{SESSIONS}/{session_id}", {"title": "Của tôi"}),
        ("DELETE", f"{SESSIONS}/{session_id}", None),
        ("PUT", f"/api/t/ai/messages/{answer_id}/rating", {"rating": "HELPFUL"}),
    ]
    for method, path, payload in attempts:
        status_code, error = _call(client, method, path, OTHER_EMPLOYEE, json=payload)
        assert (status_code, error["error"]["code"]) == (404, "MSG-32"), (method, path)
    assert _call(client, "GET", f"{SESSIONS}/{session_id}/messages")[0] == 200


def test_danh_gia_cau_tra_loi_ghi_de_va_bo_duoc(client: TestClient, library: Library) -> None:
    """Đánh giá không hữu ích → danh sách phiên đếm 1; đổi sang hữu ích; bỏ đánh giá; câu hỏi và lời chào không đánh giá
    được (400)."""
    session_id = _new_session(client)
    _, greeting = _ask(client, session_id, "Chào bạn")
    _, body = _ask(client, session_id, LEAVE_QUESTION)
    answer_id = body["data"]["answer"]["id"]
    rating_path = f"/api/t/ai/messages/{answer_id}/rating"
    status_code, rated = _call(client, "PUT", rating_path, json={"rating": "NOT_HELPFUL"})
    assert (status_code, rated["data"]["rating"]) == (200, "NOT_HELPFUL")
    _, sessions = _call(client, "GET", SESSIONS)
    assert next(row for row in sessions["data"] if row["id"] == session_id)["notHelpfulCount"] == 1
    assert _call(client, "PUT", rating_path, json={"rating": "HELPFUL"})[1]["data"]["rating"] == "HELPFUL"
    assert _call(client, "PUT", rating_path, json={"rating": None})[1]["data"]["rating"] is None
    for message_id in (body["data"]["question"]["id"], greeting["data"]["answer"]["id"]):
        bad_status, _ = _call(client, "PUT", f"/api/t/ai/messages/{message_id}/rating", json={"rating": "HELPFUL"})
        assert bad_status == 400
    wrong_value, _ = _call(client, "PUT", rating_path, json={"rating": "GREAT"})
    assert wrong_value == 400


def test_doi_ten_va_xoa_phien(client: TestClient, library: Library) -> None:
    """Đổi tên bỏ khoảng trắng hai đầu; tên rỗng → 400; xoá → `data: null`, đọc lại → 404."""
    session_id = _new_session(client)
    _ask(client, session_id, LEAVE_QUESTION)
    status_code, renamed = _call(client, "PUT", f"{SESSIONS}/{session_id}", json={"title": "  Lịch nghỉ phép  "})
    assert (status_code, renamed["data"]["title"], renamed["data"]["questionCount"]) == (200, "Lịch nghỉ phép", 1)
    assert _call(client, "PUT", f"{SESSIONS}/{session_id}", json={"title": "   "})[0] == 400
    assert _call(client, "PUT", f"{SESSIONS}/{session_id}", json={"title": "x" * 256})[0] == 400
    deleted_status, deleted = _call(client, "DELETE", f"{SESSIONS}/{session_id}")
    assert (deleted_status, deleted["data"]) == (200, None)
    assert _call(client, "GET", f"{SESSIONS}/{session_id}/messages")[0] == 404


def test_tim_phien_theo_tu_khoa_va_ngay(client: TestClient, library: Library) -> None:
    """`q` không dấu tìm trong câu hỏi; khoảng ngày hôm nay có phiên, ngày đã qua thì không."""
    session_id = _new_session(client)
    _ask(client, session_id, "Phụ cấp lưu trú của nhân viên là bao nhiêu?")
    _, found = _call(client, "GET", SESSIONS, params={"q": "PHU CAP LUU TRU"})
    assert session_id in [row["id"] for row in found["data"]]
    today = date.today().isoformat()
    _, today_rows = _call(client, "GET", SESSIONS, params={"from": today, "to": today})
    assert session_id in [row["id"] for row in today_rows["data"]]
    _, old_rows = _call(client, "GET", SESSIONS, params={"to": "2020-01-01"})
    assert old_rows["data"] == []


def test_kiem_lai_nguon_giong_het_nhau_moi_khi_khong_mo_duoc(client: TestClient, library: Library) -> None:
    """Tài liệu của Khối Văn phòng: người Phòng Nhân sự mở được, kèm tên đơn vị và tên tệp; sai thế hệ tệp, người Phòng
    Kế hoạch (ngoài phạm vi), tài liệu không có đều trả cùng một kết quả `available: false`."""
    document_id = library.document_id("minhlong", "dinh-muc-van-phong-pham")
    path = f"/api/t/ai/sources/{document_id}"
    status_code, body = _call(client, "GET", path, HR_STAFF, params={"generation": 1})
    assert status_code == 200, body
    assert body["data"] == {
        "available": True,
        "scopeType": "DEPARTMENT",
        "scopeName": "Khối Văn phòng",
        "fileName": "Định mức văn phòng phẩm 2026.xlsx",
    }
    unavailable = {"available": False, "scopeType": None, "scopeName": None, "fileName": None}
    cases = [
        (HR_STAFF, path, 2),
        (PLANNING_STAFF, path, 1),
        (HR_STAFF, "/api/t/ai/sources/999999", 1),
    ]
    for user, case_path, generation in cases:
        _, result = _call(client, "GET", case_path, user, params={"generation": generation})
        assert result["data"] == unavailable, (user, case_path, generation)
    whole_company = library.document_id("minhlong", "noi-quy-lao-dong")
    _, open_doc = _call(client, "GET", f"/api/t/ai/sources/{whole_company}", PLANNING_STAFF, params={"generation": 1})
    assert (open_doc["data"]["available"], open_doc["data"]["scopeName"]) == (True, None)
    assert _call(client, "GET", path, HR_STAFF)[0] == 400


def test_doanh_nghiep_khong_co_tro_ly_bi_chan(client: TestClient, library: Library) -> None:
    """Gói không bao gồm trợ lý → 403 ở mọi điểm cuối hỏi đáp."""
    status_code, body = _call(client, "GET", SESSIONS, 1, "anphat")
    assert (status_code, body["error"]["code"]) == (403, "MSG-31")
