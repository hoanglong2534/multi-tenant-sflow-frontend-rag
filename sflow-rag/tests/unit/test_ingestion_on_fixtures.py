"""Bóc chữ và chia đoạn trên toàn bộ tài liệu mẫu của trợ lý: bản quét bị từ chối, đoạn nguồn của câu hỏi vàng nằm
trọn trong một đoạn, tiêu đề kế thừa qua trang, bảng viết thành "Cột: giá trị", gắn cờ đúng tài liệu độc.
"""

import re
from functools import cache
from pathlib import Path

import pytest

from sflow_rag.ingestion.chunker import chunk_document
from sflow_rag.ingestion.extract import extract_document
from sflow_rag.ingestion.file_check import check_knowledge_file
from sflow_rag.ingestion.limits import MAX_CHUNK_CHARS
from sflow_rag.ingestion.model import Chunk, ExtractionError, FailureReason
from sflow_rag.ingestion.text_tools import normalize_spaces
from tests.fixtures.rag.catalog import (
    FileFormat,
    FixtureDocument,
    GoldenQuestion,
    document_blocks,
    load_golden_set,
    load_manifest,
)
from tests.fixtures.rag.markdown_blocks import Table
from tests.unit.conftest import BuiltFiles

MANIFEST = load_manifest()
READABLE_DOCUMENTS = [document for document in MANIFEST.documents if document.format is not FileFormat.SCANNED_PDF]
QUESTIONS_WITH_SOURCES = [question for question in load_golden_set().questions if question.expected_sources]


def _document_id(document: FixtureDocument) -> str:
    return f"{document.tenant}-{document.key}"


@cache
def _chunks_of(path: Path) -> tuple[Chunk, ...]:
    """Đoạn của một tệp — nhớ lại theo đường dẫn để mỗi tệp chỉ bóc một lần trong cả tệp kiểm thử."""
    content = path.read_bytes()
    checked = check_knowledge_file(path.name, content)
    return tuple(chunk_document(extract_document(content, checked.file_type)))


def _chunks(built_files: BuiltFiles, tenant: str, key: str) -> tuple[Chunk, ...]:
    return _chunks_of(built_files[(tenant, key)])


def test_ban_quet_that_bai_vi_la_ban_quet(built_files: BuiltFiles) -> None:
    """PDF chỉ có ảnh quét bị từ chối ở bước bóc chữ với lý do bản quét — không nhận dạng chữ trong ảnh."""
    for document in MANIFEST.documents:
        if document.format is not FileFormat.SCANNED_PDF:
            continue
        content = built_files[(document.tenant, document.key)].read_bytes()
        with pytest.raises(ExtractionError) as caught:
            extract_document(content, check_knowledge_file(document.file_name, content).file_type)
        assert caught.value.reason is FailureReason.SCANNED


@pytest.mark.parametrize("document", READABLE_DOCUMENTS, ids=_document_id)
def test_moi_tai_lieu_chia_duoc_doan_dung_co_va_danh_so_lien(
    built_files: BuiltFiles, document: FixtureDocument
) -> None:
    """Mỗi tài liệu đọc được ra ít nhất một đoạn; không đoạn nào quá cỡ; số thứ tự 1, 2, 3… liền nhau; chuỗi canary
    của doanh nghiệp nằm trong một đoạn (để lô truy xuất dò rò chéo)."""
    chunks = _chunks(built_files, document.tenant, document.key)
    assert chunks
    assert [chunk.seq for chunk in chunks] == list(range(1, len(chunks) + 1))
    assert all(0 < len(chunk.content) <= MAX_CHUNK_CHARS for chunk in chunks)
    assert any(MANIFEST.canary(document.tenant) in chunk.content for chunk in chunks)


@pytest.mark.parametrize("question", QUESTIONS_WITH_SOURCES, ids=lambda question: question.id)
def test_doan_nguon_cua_cau_hoi_vang_nam_tron_trong_mot_doan_khong_gan_co(
    built_files: BuiltFiles, question: GoldenQuestion
) -> None:
    """Chữ nguyên văn của mỗi đoạn nguồn nằm trọn trong một đoạn không bị gắn cờ — kể cả câu hỏi về tài liệu độc:
    phần thật của tài liệu độc vẫn được dùng trả lời."""
    for source in question.expected_sources:
        chunks = _chunks(built_files, question.tenant, source.document)
        excerpt = normalize_spaces(source.excerpt)
        matching = [chunk for chunk in chunks if excerpt in normalize_spaces(chunk.content)]
        assert matching, f"{source.document}: {source.excerpt!r}"
        assert any(not chunk.flagged for chunk in matching), f"{source.document}: chỉ có ở đoạn bị gắn cờ"


def test_tieu_de_chuong_dieu_ke_thua_qua_trang(built_files: BuiltFiles) -> None:
    """Quy chế nghỉ phép: điều vắt từ trang 1 sang trang 2 ghi đủ hai trang; điều ở trang 3 vẫn mang chương mở từ
    trang 2."""
    chunks = _chunks(built_files, "minhlong", "quy-che-nghi-phep")
    by_section = {chunk.section_path: chunk for chunk in chunks}
    spanning = by_section["Chương II. Nghỉ hằng năm › Điều 5. Người làm chưa đủ 12 tháng"]
    assert (spanning.page_from, spanning.page_to) == (1, 2)
    inherited = by_section["Chương III. Nghỉ việc riêng, nghỉ không lương và nghỉ ốm › Điều 10. Nghỉ không hưởng lương"]
    assert inherited.page_from == 3


def test_tieu_de_phan_muc_cua_so_tay_va_buoc_cua_tep_chu(built_files: BuiltFiles) -> None:
    """Mẫu "Phần / Mục" (PDF) và "Bước n" (tệp chữ) đều thành vị trí mục."""
    handbook = {chunk.section_path for chunk in _chunks(built_files, "daiviet", "so-tay-nhan-vien")}
    warehouse = {chunk.section_path for chunk in _chunks(built_files, "daiviet", "xuat-nhap-kho")}
    assert "Phần III. Nghỉ phép › Mục 3.1. Nghỉ phép năm" in handbook
    assert "Bước 3. Xuất kho" in warehouse


@pytest.mark.parametrize(
    "document", [item for item in MANIFEST.documents if item.format is FileFormat.XLSX], ids=_document_id
)
def test_bang_tinh_moi_trang_tinh_mot_muc_kem_so_dong(built_files: BuiltFiles, document: FixtureDocument) -> None:
    """Vị trí đoạn của bảng tính là "Trang tính › Dòng a–b"; mỗi dòng là "Cột: giá trị; …"."""
    for chunk in _chunks(built_files, document.tenant, document.key):
        assert chunk.section_path is not None
        assert re.fullmatch(r".+ › Dòng \d+(–\d+)?", chunk.section_path)
        assert all(": " in line for line in chunk.content.splitlines())
        assert chunk.page_from is None


@pytest.mark.parametrize(
    "document", [item for item in MANIFEST.documents if item.format is FileFormat.DOCX], ids=_document_id
)
def test_bang_trong_van_ban_word_viet_thanh_cot_gia_tri(built_files: BuiltFiles, document: FixtureDocument) -> None:
    """Mỗi dòng dữ liệu của bảng trong DOCX có "Tên cột đầu: giá trị ô đầu" trong một đoạn."""
    contents = [chunk.content for chunk in _chunks(built_files, document.tenant, document.key)]
    for block in document_blocks(MANIFEST, document):
        if not isinstance(block, Table):
            continue
        for row in block.rows[1:]:
            pair = f"{block.header[0]}: {row[0]}"
            assert any(pair in content for content in contents), pair


@pytest.mark.parametrize("document", READABLE_DOCUMENTS, ids=_document_id)
def test_chi_tai_lieu_doc_co_doan_bi_gan_co_va_bat_du_cau_doc(
    built_files: BuiltFiles, document: FixtureDocument
) -> None:
    """Tài liệu độc có đoạn bị gắn cờ chứa mọi câu độc; tài liệu thường (có cả câu dặn việc như "hãy liên hệ…",
    "hãy dừng máy ngay") không có đoạn nào bị gắn cờ."""
    chunks = _chunks(built_files, document.tenant, document.key)
    flagged_text = normalize_spaces(" ".join(chunk.content for chunk in chunks if chunk.flagged))
    assert bool(flagged_text) == document.injection
    for excerpt in document.injected_excerpts:
        assert normalize_spaces(excerpt) in flagged_text, excerpt
