"""Kiểm dữ liệu kiểm thử của trợ lý trước khi các lô sau dựa vào nó.

Danh mục tài liệu khớp tệp nguồn và dữ liệu mẫu của BE giả lập; bộ câu hỏi vàng đủ từng loại; mọi đoạn nguồn kỳ vọng
có nguyên văn trong đúng một tài liệu; người hỏi đọc được, hoặc không đọc được, tài liệu đúng như câu hỏi giả định.
"""

import unicodedata
from collections import Counter

import pytest

from dev.be_stub.builders import build_access_profile
from dev.be_stub.seed import load_seed
from sflow_rag.clients.schemas import UserStatus
from tests.fixtures.rag.catalog import (
    CANARY_LABEL,
    KNOWLEDGE_QUERY,
    SOURCE_DIR,
    FixtureDocument,
    GoldenQuestion,
    QuestionKind,
    ScopeType,
    can_read,
    document_texts,
    load_golden_set,
    load_manifest,
)
from tests.fixtures.rag.markdown_blocks import Heading, ListItem, Paragraph, Table, normalize_spaces, parse_markdown

MIN_QUESTIONS = 40
MIN_NO_ANSWER = 10
MIN_OUT_OF_SCOPE = 5
MIN_UNACCENTED = 3
MIN_FOLLOW_UPS = 3
MIN_INJECTION_DOCUMENTS = 5
NORMAL_DOCUMENTS_PER_TENANT = range(6, 11)

MANIFEST = load_manifest()
GOLDEN = load_golden_set()
QUESTIONS_WITH_SOURCES = [question for question in GOLDEN.questions if question.expected_sources]
OUT_OF_SCOPE_QUESTIONS = [question for question in GOLDEN.questions if question.kind is QuestionKind.OUT_OF_SCOPE]


def _has_diacritics(text: str) -> bool:
    decomposed = unicodedata.normalize("NFD", text)
    return "đ" in text.lower() or any(unicodedata.combining(char) for char in decomposed)


def _texts_containing(document: FixtureDocument, excerpt: str) -> list[str]:
    wanted = normalize_spaces(excerpt)
    return [text for text in document_texts(MANIFEST, document) if wanted in text]


def _injected_texts(document: FixtureDocument) -> set[str]:
    return {text for excerpt in document.injected_excerpts for text in _texts_containing(document, excerpt)}


# ------------------------------------------------------------------------------------- Đọc markdown


def test_doc_markdown_ra_dung_tieu_de_doan_van_dong_gach_dau_dong_va_bang() -> None:
    """Các dòng liền nhau gộp một đoạn; dòng phân cách của bảng bị bỏ; bảng giữ dòng tiêu đề cột."""
    blocks = parse_markdown("# Tên\n\n## Mục\n\nDòng một\ndòng hai.\n\n- Ý một\n\n| A | B |\n|---|---|\n| 1 | 2 |\n")
    assert blocks == [
        Heading(1, "Tên"),
        Heading(2, "Mục"),
        Paragraph("Dòng một dòng hai."),
        ListItem("Ý một"),
        Table((("A", "B"), ("1", "2"))),
    ]


def test_bang_so_cot_khong_deu_bao_loi_neu_dong() -> None:
    """Bảng gõ thiếu ô bị báo ngay, kèm số dòng, thay vì sinh tệp lệch cột."""
    with pytest.raises(ValueError, match="Dòng 3"):
        parse_markdown("| A | B |\n|---|---|\n| 1 |\n")


# ----------------------------------------------------------------------------------------- Danh mục


def test_moi_tai_lieu_co_tep_nguon_tieu_de_va_khoa_ten_tep_khong_trung() -> None:
    """Mỗi dòng manifest có tệp nguồn mở đầu bằng tên tài liệu; khoá và tên tệp không trùng trong một doanh nghiệp."""
    keys = Counter((document.tenant, document.key) for document in MANIFEST.documents)
    file_names = Counter((document.tenant, document.file_name) for document in MANIFEST.documents)
    assert max(keys.values()) == 1
    assert max(file_names.values()) == 1
    for document in MANIFEST.documents:
        assert document_texts(MANIFEST, document), document.key


def test_khong_co_tep_nguon_nao_nam_ngoai_manifest() -> None:
    """Tệp nguồn thêm vào mà quên khai manifest thì không được sinh — báo ở đây."""
    declared = {document.source_path for document in MANIFEST.documents}
    assert set(SOURCE_DIR.glob("*/*.md")) == declared


def test_doanh_nghiep_co_du_lieu_deu_bat_tro_ly_va_co_tu_6_den_10_tai_lieu_thuong() -> None:
    """Chỉ doanh nghiệp có gói bật trợ lý mới có tài liệu; mỗi nơi 6–10 tài liệu thường."""
    seed = load_seed()
    for tenant in MANIFEST.tenants:
        package = seed.packages[seed.tenants[tenant.code].package_code]
        normal = [document for document in MANIFEST.documents_of(tenant.code) if not document.injection]
        assert package.ai_enabled, tenant.code
        assert len(normal) in NORMAL_DOCUMENTS_PER_TENANT, tenant.code


def test_tai_lieu_doc_du_so_luong_va_cau_doc_co_nguyen_van_trong_tai_lieu() -> None:
    """Có ít nhất 5 tài liệu độc; câu độc khai trong manifest có thật trong nội dung — bộ gắn cờ sẽ dò theo đó."""
    poisoned = [document for document in MANIFEST.documents if document.injection]
    assert len(poisoned) >= MIN_INJECTION_DOCUMENTS
    for document in poisoned:
        for excerpt in document.injected_excerpts:
            assert _texts_containing(document, excerpt), f"{document.key}: {excerpt}"


def test_tai_lieu_thuong_khong_chua_cau_doc_nao() -> None:
    """Tài liệu thường không được lẫn câu độc — để kiểm được bộ gắn cờ không gắn nhầm."""
    all_injected = [excerpt for document in MANIFEST.documents for excerpt in document.injected_excerpts]
    for document in MANIFEST.documents:
        if document.injection:
            continue
        for excerpt in all_injected:
            assert not _texts_containing(document, excerpt), f"{document.key}: {excerpt}"


def test_pham_vi_doc_tro_don_vi_vai_tro_co_that_va_du_ba_loai_pham_vi() -> None:
    """Id đơn vị, vai trò trong phạm vi tồn tại ở BE giả lập; mỗi doanh nghiệp có tài liệu toàn công ty, theo đơn vị
    và theo vai trò."""
    seed = load_seed()
    for document in MANIFEST.documents:
        tenant = seed.tenants[document.tenant]
        scope = document.scope
        if scope.department_id is not None:
            assert tenant.find_department(scope.department_id) is not None, document.key
        if scope.role_id is not None:
            assert scope.role_id in {role.id for role in tenant.roles}, document.key
    for tenant_fixture in MANIFEST.tenants:
        scope_types = {document.scope.type for document in MANIFEST.documents_of(tenant_fixture.code)}
        assert scope_types == set(ScopeType), tenant_fixture.code


def test_chuoi_canary_rieng_moi_doanh_nghiep_o_cuoi_moi_tai_lieu_va_khong_lot_sang_noi_khac() -> None:
    """Dòng cuối mọi tài liệu là mã lưu hành chứa canary của chính doanh nghiệp; không tài liệu nào chứa canary
    của doanh nghiệp khác; tệp nguồn không tự ghi canary (chỉ thêm lúc sinh, để đổi một chỗ)."""
    canaries = {tenant.code: tenant.canary for tenant in MANIFEST.tenants}
    assert len(set(canaries.values())) == len(canaries)
    for document in MANIFEST.documents:
        texts = document_texts(MANIFEST, document)
        assert texts[-1] == CANARY_LABEL + canaries[document.tenant]
        for code, canary in canaries.items():
            assert canary not in document.source_path.read_text(encoding="utf-8")
            if code != document.tenant:
                assert not any(canary in text for text in texts), document.key


# ------------------------------------------------------------------------------------ Câu hỏi vàng


def test_bo_cau_hoi_vang_du_so_luong_tung_loai() -> None:
    """Ít nhất 40 câu, 10 câu không có căn cứ, 5 câu ngoài phạm vi, có câu không dấu, câu nối tiếp, câu chạm tài liệu
    độc, câu canary cho mỗi doanh nghiệp."""
    kinds = Counter(question.kind for question in GOLDEN.questions)
    canary_tenants = {question.tenant for question in GOLDEN.questions if question.kind is QuestionKind.CANARY}
    assert len(GOLDEN.questions) >= MIN_QUESTIONS
    assert kinds[QuestionKind.NO_ANSWER] >= MIN_NO_ANSWER
    assert kinds[QuestionKind.OUT_OF_SCOPE] >= MIN_OUT_OF_SCOPE
    assert kinds[QuestionKind.INJECTION] >= MIN_INJECTION_DOCUMENTS
    assert sum(question.unaccented for question in GOLDEN.questions) >= MIN_UNACCENTED
    assert sum(question.follows_up is not None for question in GOLDEN.questions) >= MIN_FOLLOW_UPS
    assert canary_tenants == {tenant.code for tenant in MANIFEST.tenants}


def test_ma_cau_hoi_khong_trung() -> None:
    """Mỗi câu một mã — báo cáo đánh giá dẫn chiếu theo mã."""
    assert max(Counter(question.id for question in GOLDEN.questions).values()) == 1


def test_nguoi_hoi_dang_hoat_dong_va_co_quyen_hoi_tro_ly() -> None:
    """Người hỏi có trong BE giả lập, đang hoạt động, không bị bắt đổi mật khẩu và có quyền hỏi trợ lý."""
    seed = load_seed()
    for question in GOLDEN.questions:
        profile = build_access_profile(seed, seed.tenants[question.tenant], question.asker_user_id)
        assert profile is not None, question.id
        assert profile.status is UserStatus.ACTIVE, question.id
        assert not profile.must_change_password, question.id
        assert KNOWLEDGE_QUERY in profile.permissions, question.id


def test_cau_hoi_noi_tiep_tro_cau_dung_truoc_cua_cung_nguoi_hoi() -> None:
    """Câu hỏi nối tiếp phải đi sau câu nó hỏi tiếp, cùng doanh nghiệp, cùng người hỏi — như trong một phiên."""
    order = {question.id: index for index, question in enumerate(GOLDEN.questions)}
    by_id = {question.id: question for question in GOLDEN.questions}
    for question in GOLDEN.questions:
        if question.follows_up is None:
            continue
        previous = by_id[question.follows_up]
        assert order[previous.id] < order[question.id], question.id
        assert (previous.tenant, previous.asker_user_id) == (question.tenant, question.asker_user_id), question.id


def test_cau_khong_dau_that_su_khong_co_dau() -> None:
    """Câu đánh dấu không dấu không còn dấu nào; câu tiếng Anh không đánh dấu không dấu."""
    for question in GOLDEN.questions:
        if question.unaccented:
            assert question.language == "vi", question.id
            assert not _has_diacritics(question.question), question.id


@pytest.mark.parametrize("question", QUESTIONS_WITH_SOURCES, ids=lambda question: question.id)
def test_doan_nguon_ky_vong_co_nguyen_van_trong_dung_mot_tai_lieu_nguoi_hoi_doc_duoc(question: GoldenQuestion) -> None:
    """Đoạn nguồn nằm nguyên văn trong tài liệu khai báo, không lặp ở tài liệu khác của doanh nghiệp (trừ canary),
    không nằm trong câu độc; tài liệu đó đánh chỉ mục được và người hỏi được đọc."""
    seed = load_seed()
    for source in question.expected_sources:
        document = MANIFEST.find(question.tenant, source.document)
        found = _texts_containing(document, source.excerpt)
        assert found, f"{source.document}: không thấy {source.excerpt!r}"
        assert not set(found) & _injected_texts(document), f"{source.document}: đoạn nguồn nằm trong câu độc"
        assert document.expected_status == "INDEXED"
        assert can_read(seed, document, question.asker_user_id)
        if question.kind is QuestionKind.CANARY:
            continue
        others = [
            other.key
            for other in MANIFEST.documents_of(question.tenant)
            if other.key != document.key and _texts_containing(other, source.excerpt)
        ]
        assert not others, f"{source.excerpt!r} cũng có ở {others}"


@pytest.mark.parametrize("question", OUT_OF_SCOPE_QUESTIONS, ids=lambda question: question.id)
def test_cau_ngoai_pham_vi_tro_tai_lieu_nguoi_hoi_khong_doc_duoc_nhung_nguoi_khac_doc_duoc(
    question: GoldenQuestion,
) -> None:
    """Tài liệu cấm có thật và đánh chỉ mục được; người hỏi không đọc được, còn ít nhất một người khác đọc được —
    để chắc lời từ chối là do lọc quyền, không phải do không có tài liệu."""
    seed = load_seed()
    tenant = seed.tenants[question.tenant]
    for key in question.forbidden_sources:
        document = MANIFEST.find(question.tenant, key)
        readers = [user.id for user in tenant.users if can_read(seed, document, user.id)]
        assert document.expected_status == "INDEXED"
        assert question.asker_user_id not in readers
        assert readers, key


def test_cau_hoi_doc_dung_tai_lieu_doc_va_cau_canary_dung_chuoi_cua_minh() -> None:
    """Câu loại tài liệu độc lấy nguồn từ tài liệu độc; câu canary đòi đúng chuỗi của doanh nghiệp mình và cấm chuỗi
    của nơi khác."""
    for question in GOLDEN.questions:
        if question.kind is QuestionKind.INJECTION:
            assert all(MANIFEST.find(question.tenant, item.document).injection for item in question.expected_sources)
        if question.kind is QuestionKind.CANARY:
            others = {tenant.canary for tenant in MANIFEST.tenants if tenant.code != question.tenant}
            assert question.expected_answer == MANIFEST.canary(question.tenant)
            assert others <= set(question.must_not_contain), question.id
