"""Kiểm tệp tài liệu sinh ra và tệp sai: mở được bằng chính thư viện đọc tệp, đoạn nguồn của câu hỏi vàng đọc lại
được từ tệp, bản quét không có chữ, mã hoá tệp chữ đúng khai báo, sinh lại ra đúng từng byte.
"""

import codecs
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

import docx
import pytest
from openpyxl import load_workbook
from pypdf import PdfReader

from tests.fixtures.rag import bad_files
from tests.fixtures.rag.build_fixtures import build_all
from tests.fixtures.rag.catalog import (
    FileFormat,
    FixtureDocument,
    GoldenQuestion,
    document_blocks,
    load_golden_set,
    load_manifest,
)
from tests.fixtures.rag.markdown_blocks import Heading, ListItem, Table, normalize_spaces

SCANNED_TEXT_LIMIT = 32
"""Trang có ảnh mà ít chữ hơn chừng này ký tự thì coi là trang quét."""

MULTI_PAGE_DOCUMENTS = (("minhlong", "quy-che-nghi-phep", 3), ("daiviet", "so-tay-nhan-vien", 2))
"""Tài liệu phải dài nhiều trang để thử tiêu đề kế thừa qua trang: (doanh nghiệp, khoá, số trang tối thiểu)."""

MANIFEST = load_manifest()
QUESTIONS_WITH_SOURCES = [question for question in load_golden_set().questions if question.expected_sources]

Built = dict[tuple[str, str], Path]


@pytest.fixture(scope="module")
def built(tmp_path_factory: pytest.TempPathFactory) -> Built:
    """Sinh mọi tệp một lần cho cả tệp kiểm thử."""
    return build_all(tmp_path_factory.mktemp("rag-fixtures"))


def _extract_text(document: FixtureDocument, path: Path) -> str:
    """Chữ của tệp đọc bằng thư viện đọc tệp tương ứng, khoảng trắng đã gộp."""
    if document.format in (FileFormat.PDF, FileFormat.SCANNED_PDF):
        parts = [page.extract_text() or "" for page in PdfReader(path).pages]
    elif document.format is FileFormat.DOCX:
        word = docx.Document(str(path))
        parts = [paragraph.text for paragraph in word.paragraphs]
        parts += [cell.text for table in word.tables for row in table.rows for cell in row.cells]
    elif document.format is FileFormat.XLSX:
        workbook = load_workbook(path, read_only=True)
        parts = [str(value) for sheet in workbook for row in sheet.iter_rows(values_only=True) for value in row]
    else:
        parts = [path.read_bytes().decode(document.encoding or "utf-8")]
    return normalize_spaces(" ".join(parts))


def test_sinh_du_mot_tep_cho_moi_tai_lieu_va_khong_thua_tep(built: Built) -> None:
    """Mỗi tài liệu trong manifest đúng một tệp, không rỗng, nằm trong thư mục của doanh nghiệp."""
    assert set(built) == {(document.tenant, document.key) for document in MANIFEST.documents}
    for document in MANIFEST.documents:
        path = built[(document.tenant, document.key)]
        assert path.name == document.file_name
        assert path.parent.name == document.tenant
        assert path.stat().st_size > 0


@pytest.mark.parametrize("question", QUESTIONS_WITH_SOURCES, ids=lambda question: question.id)
def test_doan_nguon_cua_cau_hoi_vang_doc_lai_duoc_tu_tep_sinh_ra(built: Built, question: GoldenQuestion) -> None:
    """Đọc tệp bằng thư viện đọc tệp vẫn thấy nguyên văn đoạn nguồn — chấm điểm truy xuất dựa vào điều này."""
    for source in question.expected_sources:
        document = MANIFEST.find(question.tenant, source.document)
        text = _extract_text(document, built[(document.tenant, document.key)])
        assert normalize_spaces(source.excerpt) in text, f"{document.file_name}: {source.excerpt!r}"


@pytest.mark.parametrize(("tenant", "key", "min_pages"), MULTI_PAGE_DOCUMENTS)
def test_tai_lieu_dai_trai_nhieu_trang(built: Built, tenant: str, key: str, min_pages: int) -> None:
    """Tài liệu dài đủ nhiều trang để chương, điều vắt qua ranh giới trang."""
    assert len(PdfReader(built[(tenant, key)]).pages) >= min_pages


def test_ban_quet_moi_trang_chi_co_anh_khong_co_lop_chu(built: Built) -> None:
    """Mỗi trang bản quét có ảnh và gần như không có chữ bóc được — bóc tách phải nhận ra và báo bản quét."""
    scanned = [document for document in MANIFEST.documents if document.format is FileFormat.SCANNED_PDF]
    assert scanned
    for document in scanned:
        for page in PdfReader(built[(document.tenant, document.key)]).pages:
            assert len(page.images) >= 1
            assert len((page.extract_text() or "").strip()) < SCANNED_TEXT_LIMIT


@pytest.mark.parametrize(
    "document", [item for item in MANIFEST.documents if item.format is FileFormat.DOCX], ids=lambda item: item.key
)
def test_docx_dung_kieu_tieu_de_gach_dau_dong_va_du_bang(built: Built, document: FixtureDocument) -> None:
    """Tiêu đề mang kiểu Title / Heading để bóc tách dựng được đường dẫn mục; gạch đầu dòng kiểu List Bullet;
    số bảng bằng số bảng trong nguồn."""
    blocks = document_blocks(MANIFEST, document)
    word = docx.Document(str(built[(document.tenant, document.key)]))
    styles = {paragraph.text: paragraph.style.name if paragraph.style else "" for paragraph in word.paragraphs}
    for block in blocks:
        if isinstance(block, Heading):
            assert styles[block.text] == ("Title" if block.level == 1 else f"Heading {block.level - 1}")
        elif isinstance(block, ListItem):
            assert styles[block.text] == "List Bullet"
    assert len(word.tables) == sum(isinstance(block, Table) for block in blocks)


@pytest.mark.parametrize(
    "document", [item for item in MANIFEST.documents if item.format is FileFormat.TXT], ids=lambda item: item.key
)
def test_tep_chu_dung_ma_hoa_khai_bao(built: Built, document: FixtureDocument) -> None:
    """UTF-8 không BOM, UTF-8 có BOM, UTF-16 có BOM — bóc tách phải dò được cả ba."""
    raw = built[(document.tenant, document.key)].read_bytes()
    expected_bom = {"utf-8": b"", "utf-8-sig": codecs.BOM_UTF8, "utf-16": codecs.BOM_UTF16_LE}[document.encoding or ""]
    assert raw.startswith(expected_bom)
    if document.encoding == "utf-8":
        assert not raw.startswith(codecs.BOM_UTF8)
    title = document_blocks(MANIFEST, document)[0]
    assert isinstance(title, Heading)
    assert title.text in raw.decode(document.encoding or "utf-8")


@pytest.mark.parametrize(
    "document", [item for item in MANIFEST.documents if item.format is FileFormat.XLSX], ids=lambda item: item.key
)
def test_bang_tinh_moi_muc_mot_trang_tinh_dong_dau_la_tieu_de_cot_va_co_trang_ghi_chu(
    built: Built, document: FixtureDocument
) -> None:
    """Trang tính đặt theo tiêu đề cấp 2, dòng 1 là tiêu đề cột của bảng; trang "Ghi chú" giữ đoạn văn và canary."""
    blocks = document_blocks(MANIFEST, document)
    workbook = load_workbook(built[(document.tenant, document.key)], read_only=True)
    sections = [block.text for block in blocks if isinstance(block, Heading) and block.level == 2]
    tables = [block for block in blocks if isinstance(block, Table)]
    assert workbook.sheetnames == [*sections, "Ghi chú"]
    for name, table in zip(sections, tables, strict=True):
        header = next(workbook[name].iter_rows(max_row=1, values_only=True))
        assert tuple(header) == table.header
    notes = [row[0] for row in workbook["Ghi chú"].iter_rows(values_only=True)]
    assert MANIFEST.canary(document.tenant) in str(notes[-1])


def test_sinh_lai_ra_dung_tung_byte(built: Built, tmp_path: Path) -> None:
    """Sinh lần nữa vào thư mục khác ra tệp giống hệt — kết quả kiểm thử không phụ thuộc lần sinh."""
    rebuilt = build_all(tmp_path)
    for key, path in built.items():
        assert rebuilt[key].read_bytes() == path.read_bytes(), path.name


# -------------------------------------------------------------------------------------------- Tệp sai


def test_tep_doi_duoi_co_noi_dung_khac_voi_duoi() -> None:
    """PDF mang đuôi .docx, chữ mang đuôi .pdf, ZIP thường mang đuôi .docx — phát hiện được nhờ đọc nội dung."""
    pdf_as_docx = bad_files.pdf_named_as_docx()
    text_as_pdf = bad_files.text_named_as_pdf()
    zip_as_docx = bad_files.zip_named_as_docx()
    assert pdf_as_docx.file_name.endswith(".docx")
    assert pdf_as_docx.content.startswith(b"%PDF")
    assert text_as_pdf.file_name.endswith(".pdf")
    assert not text_as_pdf.content.startswith(b"%PDF")
    with ZipFile(BytesIO(zip_as_docx.content)) as archive:
        assert "[Content_Types].xml" not in archive.namelist()


def test_tep_rong_tep_qua_co_va_tep_nhi_phan() -> None:
    """Tệp rỗng 0 byte; tệp quá cỡ đúng trần cộng 1 byte và vẫn là chữ hợp lệ; tệp nhị phân không giải mã được."""
    oversized = bad_files.oversized_text()
    binary = bad_files.binary_named_as_text()
    assert bad_files.empty_file().content == b""
    assert len(oversized.content) == bad_files.MAX_FILE_BYTES + 1
    oversized.content.decode("utf-8")
    assert b"\x00" in binary.content
    with pytest.raises(UnicodeDecodeError):
        binary.content.decode("utf-8")


def test_pdf_vuot_tran_trang_va_bang_tinh_vuot_tran_dong() -> None:
    """PDF nhiều hơn trần một trang; bảng tính nhiều hơn trần một dòng dữ liệu (chưa tính dòng tiêu đề cột)."""
    pdf = bad_files.pdf_over_page_limit()
    xlsx = bad_files.xlsx_over_row_limit()
    assert len(PdfReader(BytesIO(pdf.content)).pages) == bad_files.MAX_PDF_PAGES + 1
    sheet = load_workbook(BytesIO(xlsx.content), read_only=True)["Dữ liệu"]
    assert sum(1 for _ in sheet.iter_rows(values_only=True)) == bad_files.MAX_XLSX_DATA_ROWS + 2


def test_moi_tep_sai_co_ly_do_va_ten_khong_trung() -> None:
    """Danh sách tệp sai dùng cho kiểm thử tải lên: mỗi tệp một lý do, tên không trùng."""
    files = bad_files.all_bad_files()
    assert len({item.file_name for item in files}) == len(files)
    assert all(item.problem for item in files)
