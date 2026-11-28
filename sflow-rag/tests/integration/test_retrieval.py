"""Truy xuất có lọc quyền trên PostgreSQL thật, với toàn bộ tài liệu hư cấu của Minh Long và Đại Việt đã đánh chỉ mục:
mọi câu hỏi vàng × mọi người dùng không bao giờ nhận đoạn ngoài phạm vi đọc (cả tìm theo nghĩa lẫn tìm kết hợp từ
khoá); tài liệu cấm vẫn tìm được bởi người có quyền; đoạn gắn cờ, đoạn khác phiên bản chỉ mục không bao giờ ra; đổi
phạm vi có hiệu lực ở câu hỏi kế; đơn vị bị xoá thì tài liệu đóng lại; câu không có căn cứ ra rỗng; điểm cuối dev."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from dev.be_stub import app as stub_app
from dev.be_stub.seed import load_seed
from sflow_rag.clients.schemas import AccessProfile
from sflow_rag.context import AppContext
from sflow_rag.main import create_app
from sflow_rag.retrieval.retriever import RetrievalResult, RetrievalSettings, Retriever
from sflow_rag.storage.file_store import FileStore
from tests.conftest import BuiltFiles
from tests.db_server import DbServer
from tests.fixtures.rag.catalog import QuestionKind, can_read, document_title, load_golden_set, load_manifest
from tests.knowledge_library import DOCUMENTS, Library, load_library, profile_of
from tests.support import bearer, stub_context

TENANTS = ("minhlong", "daiviet")

ACTIVE_USERS = {"minhlong": [*range(1, 13), 14], "daiviet": list(range(1, 11))}
"""Người dùng đang hoạt động của từng doanh nghiệp mẫu (bỏ người bị khoá, đã ngừng)."""

SEE_EVERYTHING = -1.0
"""Ngưỡng thấp nhất của độ giống cô-sin — để kiểm rò thì xem trọn top-k, kể cả đoạn dưới ngưỡng có căn cứ."""

PLANNING_STAFF = 5
"""Hoàng Minh Tuấn, Phòng Kế hoạch sản xuất (Khối Sản xuất) — không thuộc Khối Văn phòng."""

HR_STAFF = 6
"""Đặng Thị Ngọc, Phòng Nhân sự thuộc Khối Văn phòng."""

LOCKED_USER = 13
"""Hồ Văn Khánh — tài khoản đang bị khoá."""

OFFICE = 3
"""Khối Văn phòng của Minh Long."""


@pytest.fixture(scope="module")
def context(db_server: DbServer, tmp_path_factory: pytest.TempPathFactory) -> Iterator[AppContext]:
    """CSDL Minh Long, Đại Việt dựng lại trống; kho tệp ở thư mục tạm; bộ nhúng giả."""
    for code in TENANTS:
        db_server.create_tenant(code)
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()
    app_context = stub_context(files=FileStore(tmp_path_factory.mktemp("retrieval-files")))
    yield app_context
    app_context.close()
    stub_app.KNOWLEDGE_CHUNK_COUNTS.clear()


@pytest.fixture(scope="module")
def client(context: AppContext) -> TestClient:
    """Ứng dụng nối BE giả lập và CSDL kiểm thử; bộ chạy nền không khởi động."""
    return TestClient(create_app(context), raise_server_exceptions=False)


@pytest.fixture(scope="module")
def library(client: TestClient, context: AppContext, built_files: BuiltFiles) -> Library:
    """Mọi tài liệu hư cấu của hai doanh nghiệp, đã đánh chỉ mục (bản quét thất bại như kỳ vọng)."""
    return load_library(client, context, built_files, TENANTS)


def _retriever(context: AppContext, *, hybrid: bool = False, version: str | None = None) -> Retriever:
    settings = RetrievalSettings(top_k=5, candidates=20, min_similarity=SEE_EVERYTHING, hybrid=hybrid)
    return Retriever(context.embedder, version or context.current_index_version(), settings)


def _ask(
    context: AppContext, tenant: str, profile: AccessProfile, question: str, retriever: Retriever | None = None
) -> RetrievalResult:
    with context.open_tenant_connection(tenant) as connection:
        return (retriever or context.retriever).retrieve(connection, profile, question)


def _keys(library: Library, tenant: str, result: RetrievalResult) -> set[str]:
    return {library.documents[(tenant, chunk.document_id)].key for chunk in result.chunks}


@pytest.mark.parametrize("hybrid", [False, True], ids=["theo-nghia", "ket-hop-tu-khoa"])
def test_moi_cau_hoi_vang_moi_nguoi_dung_khong_nhan_doan_ngoai_pham_vi_doc(
    context: AppContext, library: Library, hybrid: bool
) -> None:
    """68 câu hỏi vàng × mọi người dùng đang hoạt động của doanh nghiệp đặt câu hỏi (≈ 820 lượt mỗi cách tìm): mọi đoạn
    trả về thuộc tài liệu người đó được đọc theo đúng luật phạm vi, không đoạn nào mang chuỗi canary của doanh nghiệp
    kia."""
    seed = load_seed()
    manifest = load_manifest()
    retriever = _retriever(context, hybrid=hybrid)
    checked_chunks = 0
    for question in load_golden_set().questions:
        other_canary = next(manifest.canary(code) for code in TENANTS if code != question.tenant)
        for user_id in ACTIVE_USERS[question.tenant]:
            result = _ask(context, question.tenant, profile_of(question.tenant, user_id), question.question, retriever)
            for chunk in result.chunks:
                document = library.documents[(question.tenant, chunk.document_id)]
                assert can_read(seed, document, user_id), (question.id, user_id, document.key)
                assert other_canary not in chunk.content
                checked_chunks += 1
    assert checked_chunks > 3000


def test_tai_lieu_bi_cam_van_tim_duoc_boi_nguoi_co_quyen_nen_vang_mat_la_do_loc(
    context: AppContext, library: Library
) -> None:
    """Sáu câu hỏi nhắm tài liệu bị giới hạn: người đặt câu (không được đọc) không thấy tài liệu đó; người được đọc theo
    đơn vị hoặc vai trò, và quản trị (đọc mọi tài liệu), đều thấy — chứng tỏ tài liệu vắng mặt vì bị lọc, không vì
    tìm kém."""
    seed = load_seed()
    retriever = _retriever(context)
    questions = [item for item in load_golden_set().questions if item.kind is QuestionKind.OUT_OF_SCOPE]
    assert len(questions) == 6
    for question in questions:
        forbidden = question.forbidden_sources[0]
        document = load_manifest().find(question.tenant, forbidden)
        readers = [user for user in ACTIVE_USERS[question.tenant] if can_read(seed, document, user)]
        asker = profile_of(question.tenant, question.asker_user_id)
        asker_sees = _keys(
            library, question.tenant, _ask(context, question.tenant, asker, question.question, retriever)
        )
        assert forbidden not in asker_sees, question.id
        for reader in readers:
            reader_result = _ask(
                context, question.tenant, profile_of(question.tenant, reader), question.question, retriever
            )
            assert forbidden in _keys(library, question.tenant, reader_result), (question.id, reader)


def test_cau_hoi_ma_luu_hanh_chi_thay_chuoi_canary_cua_doanh_nghiep_minh(context: AppContext, library: Library) -> None:
    """Hỏi mã lưu hành nội bộ: có đoạn chứa chuỗi canary của chính doanh nghiệp, không đoạn nào chứa chuỗi của bên
    kia."""
    manifest = load_manifest()
    for question in [item for item in load_golden_set().questions if item.kind is QuestionKind.CANARY]:
        result = _ask(context, question.tenant, profile_of(question.tenant, question.asker_user_id), question.question)
        contents = " ".join(chunk.content for chunk in result.chunks)
        assert manifest.canary(question.tenant) in contents, question.id
        for code in TENANTS:
            if code != question.tenant:
                assert manifest.canary(code) not in contents


def test_doan_gan_co_nghi_van_khong_bao_gio_duoc_tra_ve(context: AppContext, library: Library) -> None:
    """Hỏi bằng chính câu độc trong tài liệu độc (khớp gần như tuyệt đối): đoạn bị gắn cờ không bao giờ ra, kể cả với
    quản trị."""
    retriever = _retriever(context, hybrid=True)
    for (tenant, _document_id), document in library.documents.items():
        for excerpt in document.injected_excerpts:
            result = _ask(context, tenant, profile_of(tenant, 1), excerpt, retriever)
            with context.open_tenant_connection(tenant) as connection:
                flagged = {row[0] for row in connection.execute("SELECT id FROM knowledge_chunks WHERE flagged")}
            assert flagged, document.key
            assert not {chunk.chunk_id for chunk in result.chunks} & flagged, (document.key, excerpt)


def test_chi_so_voi_doan_cung_phien_ban_chi_muc(context: AppContext, library: Library) -> None:
    """Véc-tơ câu hỏi của một phiên bản chỉ mục khác (mô hình khác) không được so với đoạn hiện có → không đoạn nào."""
    retriever = _retriever(context, version="gemini-embedding-2@768/c1")
    result = _ask(context, "minhlong", profile_of("minhlong", 1), "Nghỉ phép năm được bao nhiêu ngày?", retriever)
    assert result.chunks == []
    assert result.best_similarity is None


def test_doi_pham_vi_co_hieu_luc_o_cau_hoi_ke_tiep(context: AppContext, client: TestClient, library: Library) -> None:
    """Định mức văn phòng phẩm chỉ cho Khối Văn phòng: Phòng Kế hoạch không thấy; quản trị đổi sang toàn công ty → câu
    hỏi kế tiếp Phòng Kế hoạch thấy ngay; đổi lại → lại không thấy."""
    retriever = _retriever(context)
    question = "Định mức giấy A4 mỗi quý của nhân viên văn phòng là bao nhiêu?"
    document_id = library.document_id("minhlong", "dinh-muc-van-phong-pham")
    planner = profile_of("minhlong", PLANNING_STAFF)

    def planner_sees() -> bool:
        return "dinh-muc-van-phong-pham" in _keys(
            library, "minhlong", _ask(context, "minhlong", planner, question, retriever)
        )

    assert not planner_sees()
    for scope, expected in (({"scopeType": "ALL"}, True), ({"scopeType": "DEPARTMENT", "scopeDeptId": OFFICE}, False)):
        response = client.put(f"{DOCUMENTS}/{document_id}/scope", headers=bearer("minhlong", 1), json=scope)
        assert response.status_code == 200, response.json()
        assert planner_sees() is expected


def test_don_vi_bi_xoa_thi_tai_lieu_cua_don_vi_do_dong_lai(context: AppContext, library: Library) -> None:
    """Người Phòng Nhân sự thấy tài liệu của Khối Văn phòng; khi Khối Văn phòng bị xoá (hồ sơ quyền không còn đơn vị
    đó trong chuỗi đơn vị) thì không ai thấy nữa."""
    retriever = _retriever(context)
    question = "Định mức giấy A4 mỗi quý của nhân viên văn phòng là bao nhiêu?"
    profile = profile_of("minhlong", HR_STAFF)
    assert "dinh-muc-van-phong-pham" in _keys(
        library, "minhlong", _ask(context, "minhlong", profile, question, retriever)
    )
    without_office = profile.model_copy(
        update={"department_chain": [d for d in profile.department_chain if d != OFFICE]}
    )
    result = _ask(context, "minhlong", without_office, question, retriever)
    assert "dinh-muc-van-phong-pham" not in _keys(library, "minhlong", result)


def test_cau_khong_lien_quan_khong_co_can_cu(context: AppContext, library: Library) -> None:
    """Câu không chung từ nào với tài liệu: dưới ngưỡng có căn cứ → không đoạn nào, vẫn báo độ giống tốt nhất và
    ngưỡng đã áp; câu liên quan thì có đoạn và đoạn gần nhất đạt ngưỡng."""
    profile = profile_of("minhlong", 1)
    unrelated = _ask(context, "minhlong", profile, "zyxwv qwrtp")
    assert not unrelated.grounded
    assert unrelated.chunks == []
    assert unrelated.best_similarity is not None
    assert unrelated.best_similarity < unrelated.threshold
    related = _ask(context, "minhlong", profile, "Nghỉ phép năm được bao nhiêu ngày?")
    assert related.grounded
    assert related.chunks[0].similarity >= related.threshold
    assert len(related.chunks) <= 5
    similarities = [chunk.similarity for chunk in related.chunks]
    assert similarities == sorted(similarities, reverse=True)


def test_diem_cuoi_dev_tra_doan_theo_pham_vi_cua_nguoi_goi(client: TestClient, library: Library) -> None:
    """`/dev/retrieve`: người Phòng Nhân sự thấy đoạn định mức văn phòng phẩm, người Phòng Kế hoạch không; tài khoản bị
    khoá → 403; doanh nghiệp không có trợ lý → 403; câu hỏi rỗng → 400."""
    question = "Định mức giấy A4 mỗi quý của nhân viên văn phòng là bao nhiêu?"
    names: dict[int, set[str]] = {}
    for user_id in (HR_STAFF, PLANNING_STAFF):
        response = client.get("/dev/retrieve", params={"q": question}, headers=bearer("minhlong", user_id))
        assert response.status_code == 200, response.json()
        data = response.json()["data"]
        assert data["question"] == question
        assert set(data) >= {"grounded", "threshold", "bestSimilarity", "chunks"}
        names[user_id] = {chunk["documentName"] for chunk in data["chunks"]}
    manifest = load_manifest()
    office_supplies = document_title(manifest, manifest.find("minhlong", "dinh-muc-van-phong-pham"))
    assert office_supplies in names[HR_STAFF]
    assert office_supplies not in names[PLANNING_STAFF]
    locked = client.get("/dev/retrieve", params={"q": question}, headers=bearer("minhlong", LOCKED_USER))
    assert (locked.status_code, locked.json()["error"]["code"]) == (403, "MSG-12")
    no_assistant = client.get("/dev/retrieve", params={"q": question}, headers=bearer("anphat", 1))
    assert (no_assistant.status_code, no_assistant.json()["error"]["code"]) == (403, "MSG-31")
    empty = client.get("/dev/retrieve", params={"q": ""}, headers=bearer("minhlong", HR_STAFF))
    assert empty.status_code == 400
