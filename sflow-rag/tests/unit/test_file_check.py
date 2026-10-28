"""Kiểm tệp tri thức lúc tải lên: loại tệp theo nội dung thật, đuôi lệch, rỗng, quá dung lượng, quá số trang hoặc số
dòng — và câu báo hai ngôn ngữ nói đúng sai ở đâu.
"""

from io import BytesIO
from zipfile import ZipFile

import pytest
from pypdf import PdfReader

from sflow_rag.common.errors import AppError
from sflow_rag.common.messages import Language, render_message
from sflow_rag.ingestion.file_check import check_knowledge_file, detect_file_type
from sflow_rag.ingestion.model import FileType
from tests.fixtures.rag import bad_files
from tests.fixtures.rag.catalog import FileFormat, FixtureDocument, load_manifest
from tests.unit.conftest import BuiltFiles

MANIFEST = load_manifest()

EXPECTED_TYPES = {
    FileFormat.PDF: FileType.PDF,
    FileFormat.SCANNED_PDF: FileType.PDF,
    FileFormat.DOCX: FileType.DOCX,
    FileFormat.TXT: FileType.TXT,
    FileFormat.XLSX: FileType.XLSX,
}
"""Loại tệp máy chủ phải nhận ra cho từng định dạng tài liệu mẫu — bản quét vẫn là PDF hợp lệ lúc tải lên."""


def _rejection(file_name: str, content: bytes) -> AppError:
    with pytest.raises(AppError) as caught:
        check_knowledge_file(file_name, content)
    return caught.value


def _messages(error: AppError) -> tuple[str, str]:
    """Câu báo tiếng Việt và tiếng Anh của lỗi."""
    return render_message(error.code, Language.VI, error.params), render_message(error.code, Language.EN, error.params)


@pytest.mark.parametrize("document", MANIFEST.documents, ids=lambda document: f"{document.tenant}-{document.key}")
def test_moi_tep_mau_qua_kiem_va_nhan_dung_loai(built_files: BuiltFiles, document: FixtureDocument) -> None:
    """Mọi tài liệu mẫu (kể cả bản quét — bị từ chối ở bước bóc chữ, không phải lúc tải lên) qua kiểm và đúng loại;
    PDF kèm số trang."""
    path = built_files[(document.tenant, document.key)]
    checked = check_knowledge_file(path.name, path.read_bytes())
    assert checked.file_type is EXPECTED_TYPES[document.format]
    assert checked.size_bytes == path.stat().st_size
    if checked.file_type is FileType.PDF:
        assert checked.page_count == len(PdfReader(path).pages)
    else:
        assert checked.page_count is None


@pytest.mark.parametrize("bad_file", bad_files.all_bad_files(), ids=lambda bad_file: bad_file.problem)
def test_moi_tep_sai_bi_tu_choi_400_dung_cau_bao(bad_file: bad_files.BadFile) -> None:
    """Tệp sai loại, lệch đuôi, rỗng, quá 20 MB bị báo "Tệp không hợp lệ"; quá số trang, số dòng bị báo vượt
    giới hạn."""
    error = _rejection(bad_file.file_name, bad_file.content)
    assert error.status_code == 400
    assert error.code == bad_file.expected_code


def test_doi_duoi_cau_bao_noi_ro_duoi_va_noi_dung_that() -> None:
    """PDF mang đuôi .docx: câu báo nêu loại được nhận, trần 20 MB, đuôi tệp và loại nội dung thật — đủ hai ngôn ngữ."""
    bad_file = bad_files.pdf_named_as_docx()
    vietnamese, english = _messages(_rejection(bad_file.file_name, bad_file.content))
    assert "PDF, DOCX, TXT, XLSX" in vietnamese
    assert "20 MB" in vietnamese
    assert "DOCX nhưng nội dung là PDF" in vietnamese
    assert "DOCX but the content is PDF" in english


def test_tep_qua_co_mot_byte_van_hien_lon_hon_tran() -> None:
    """Dung lượng làm tròn lên một chữ số thập phân, dấu phẩy ở tiếng Việt, dấu chấm ở tiếng Anh."""
    bad_file = bad_files.oversized_text()
    vietnamese, english = _messages(_rejection(bad_file.file_name, bad_file.content))
    assert "TXT, 20,1 MB" in vietnamese
    assert "TXT, 20.1 MB" in english


def test_vuot_so_trang_va_so_dong_neu_dung_con_so_theo_ngon_ngu() -> None:
    """Câu báo vượt giới hạn nêu tên tệp và số trang / số dòng thật bằng đúng ngôn ngữ."""
    pdf = bad_files.pdf_over_page_limit()
    xlsx = bad_files.xlsx_over_row_limit()
    pdf_vi, pdf_en = _messages(_rejection(pdf.file_name, pdf.content))
    xlsx_vi, xlsx_en = _messages(_rejection(xlsx.file_name, xlsx.content))
    assert pdf.file_name in pdf_vi
    assert "301 trang" in pdf_vi
    assert "301 pages" in pdf_en
    assert "10.001 dòng" in xlsx_vi
    assert "10,001 rows" in xlsx_en


def test_du_lieu_nhi_phan_bao_khong_ro_loai() -> None:
    """Dữ liệu nhị phân mang đuôi .txt không giải mã được thành chữ."""
    bad_file = bad_files.binary_named_as_text()
    vietnamese, english = _messages(_rejection(bad_file.file_name, bad_file.content))
    assert "TXT (không rõ loại)" in vietnamese
    assert "TXT (unknown type)" in english


def test_duoi_viet_hoa_van_duoc_nhan(built_files: BuiltFiles) -> None:
    """Đuôi tệp so không phân biệt hoa thường — "QUY CHE.PDF" là PDF hợp lệ."""
    document = MANIFEST.find("minhlong", "quy-che-nghi-phep")
    content = built_files[(document.tenant, document.key)].read_bytes()
    assert check_knowledge_file("QUY CHE.PDF", content).file_type is FileType.PDF


def test_pdf_hong_dung_chu_ky_bi_bao_khong_hop_le() -> None:
    """Đầu tệp có chữ ký PDF nhưng phần còn lại hỏng — không đếm được trang nên là tệp không hợp lệ."""
    error = _rejection("Hỏng.pdf", b"%PDF-1.7\nkhong phai pdf that\n")
    assert error.code == "MSG-84"


def test_nhan_dang_docx_va_xlsx_theo_phan_chinh_cua_tep_office() -> None:
    """Tệp ZIP có phần khai báo Office: có phần văn bản là DOCX, có phần sổ tính là XLSX, không có là ZIP thường."""
    assert detect_file_type(_office_zip("word/document.xml")) is FileType.DOCX
    assert detect_file_type(_office_zip("xl/workbook.xml")) is FileType.XLSX
    assert detect_file_type(_office_zip("ppt/presentation.xml")) == "ZIP"


def _office_zip(main_part: str) -> bytes:
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr(main_part, "<x/>")
    return buffer.getvalue()
