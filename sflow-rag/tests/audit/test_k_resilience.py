"""Rà soát độ bền, tài nguyên, thời gian: tệp lớn đúng biên, tệp Word nhiều đoạn trống, đĩa đầy khi tải lên, tệp gốc
mất trên đĩa, ngày giờ không múi giờ trong mã. Mỗi ca viết theo hành vi mong đợi."""

import errno
import io
import re
import time
import zipfile
from pathlib import Path

import docx
import pytest
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

from sflow_rag.ingestion.extract import extract_document
from sflow_rag.ingestion.model import FileType
from tests.audit.conftest import DOCUMENTS, TENANT, Kit
from tests.conftest import BuiltFiles
from tests.support import bearer

pytestmark = pytest.mark.audit

SOURCE_ROOT = Path(__file__).resolve().parents[2] / "src" / "sflow_rag"


def _pdf_with_text_pages(page_count: int) -> bytes:
    """PDF `page_count` trang, mỗi trang một điều quy chế có chữ thật (không dấu — phông mặc định không có dấu)."""
    buffer = io.BytesIO()
    canvas = Canvas(buffer, pagesize=A4, invariant=1)
    for page_number in range(1, page_count + 1):
        canvas.drawString(72, 760, f"Dieu {page_number}. Quy dinh ve cong tac phi va phu cap luu tru cua nhan vien.")
        canvas.drawString(72, 740, f"Muc phu cap tai dieu {page_number} la {page_number * 1000} dong moi dem cong tac.")
        canvas.showPage()
    canvas.save()
    return buffer.getvalue()


def _docx_with_empty_paragraphs(count: int) -> bytes:
    """Tệp Word một đoạn có chữ rồi `count` đoạn trống — như văn bản dùng phím Enter để giãn trang; tệp nén vài chục
    KB."""
    template = io.BytesIO()
    document = docx.Document()
    document.add_paragraph("Quy chế thử: phụ cấp lưu trú khi đi công tác là 500.000 đồng mỗi đêm.")
    document.save(template)
    source = zipfile.ZipFile(io.BytesIO(template.getvalue()))
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as target:
        for item in source.infolist():
            data = source.read(item.filename)
            if item.filename == "word/document.xml":
                data = data.decode().replace("</w:body>", "<w:p/>" * count + "</w:body>", 1).encode()
            target.writestr(item, data)
    return buffer.getvalue()


# ------------------------------------------------------------------------------------------------------- K01


@pytest.mark.slow
def test_k01_pdf_300_trang_danh_chi_muc_trong_thoi_han(kit: Kit) -> None:
    """PDF đúng 300 trang: đánh chỉ mục xong (bộ nhúng giả, không tính thời gian chờ dịch vụ) trong 5 giây mỗi trang."""
    status_code, body = kit.upload_bytes("dai.pdf", _pdf_with_text_pages(300))
    assert status_code == 202, body
    started = time.perf_counter()
    kit.drain()
    elapsed = time.perf_counter() - started
    assert kit.rows("SELECT status FROM knowledge_documents")[0][0] == "INDEXED"
    assert elapsed < 300 * 5


@pytest.mark.slow
def test_k01_tep_word_nhieu_doan_trong_boc_chu_nhanh() -> None:
    """Tệp Word 40 KB có 20.000 đoạn trống: bóc chữ xong trong vài giây — không giữ luồng chạy nền hàng chục giây (bộ
    chạy nền chỉ có hai luồng, quá 15 phút còn bị coi là bỏ dở và xếp lại)."""
    content = _docx_with_empty_paragraphs(20_000)
    started = time.perf_counter()
    document = extract_document(content, FileType.DOCX)
    elapsed = time.perf_counter() - started
    assert document.blocks
    assert elapsed < 5, f"bóc chữ mất {elapsed:.1f} giây"


# ------------------------------------------------------------------------------------------------------- K03


def test_k03_dia_day_khi_tai_len_bao_loi_ro_va_khong_de_lai_tep_do_dang(
    kit: Kit, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Đĩa đầy giữa lúc ghi tệp: phản hồi là lỗi khuôn bốn khoá (không lộ đường dẫn), không có tài liệu nào được ghi và
    thư mục kho không còn tệp ghi dở."""
    real_write = Path.write_bytes

    def write_half_then_fail(self: Path, data: bytes) -> int:
        real_write(self, data[: len(data) // 2])
        raise OSError(errno.ENOSPC, "No space left on device", str(self))

    monkeypatch.setattr(Path, "write_bytes", write_half_then_fail)
    status_code, body = kit.upload_bytes("a.txt", ("Quy chế công tác phí " * 50).encode())
    monkeypatch.undo()
    assert status_code >= 500, body
    assert body["success"] is False
    assert body["error"]["code"]
    assert str(kit.files_root) not in str(body)
    assert [path.name for path in kit.files_root.rglob("*") if path.is_file()] == []


def test_k03_tep_goc_mat_thi_tai_ve_bao_404(kit: Kit, built_files: BuiltFiles) -> None:
    """Bản ghi còn mà tệp gốc mất trên đĩa: tải tệp gốc trả 404 khuôn bốn khoá, không 500."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    for path in kit.files_root.rglob("*"):
        if path.is_file():
            path.unlink()
    response = kit.client.get(f"{DOCUMENTS}/{document_id}/file", headers=bearer(TENANT, 1))
    assert response.status_code == 404
    assert response.json()["error"]["code"]


def test_k03_tep_goc_mat_thi_xu_ly_lai_that_bai_ngay_voi_ly_do_ro(kit: Kit, built_files: BuiltFiles) -> None:
    """Tài liệu lỗi, tệp gốc đã mất trên đĩa; bấm xử lý lại: thất bại ngay với lý do "không đọc được tệp", không thử lại
    ba lần."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    for path in kit.files_root.rglob("*"):
        if path.is_file():
            path.unlink()
    kit.drain()
    rows = kit.rows(
        "SELECT status, failure_reason, attempt_count FROM knowledge_files WHERE document_id = %s", (document_id,)
    )
    assert rows == [("FAILED", "UNREADABLE", 1)]


# ------------------------------------------------------------------------------------------------------- K04

NAIVE_TIME = re.compile(r"datetime\.now\(\)|datetime\.utcnow\(|date\.today\(\)|datetime\.today\(\)|time\.localtime\(")


def test_k04_ma_khong_dung_ngay_gio_khong_mui_gio() -> None:
    """Mọi chỗ lấy ngày giờ hiện tại trong mã rag-service đều có múi giờ (UTC hoặc giờ Việt Nam)."""
    offenders = [
        f"{path.relative_to(SOURCE_ROOT)}:{number}"
        for path in SOURCE_ROOT.rglob("*.py")
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1)
        if NAIVE_TIME.search(line)
    ]
    assert offenders == []


# ------------------------------------------------------------------------------------------------------- K02


def test_k02_chuoi_loi_lien_tiep_khong_ro_ket_noi(kit: Kit, built_files: BuiltFiles) -> None:
    """30 lần gọi lỗi liên tiếp (404, 409, 400 và cả lỗi 500 do tên có ký tự NUL): sau đó bảng tài liệu vẫn mở được
    ngay — mọi kết nối CSDL đã được trả về bể."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    for _ in range(6):
        kit.call("DELETE", f"{DOCUMENTS}/999999")
        kit.call("POST", f"{DOCUMENTS}/{document_id}/reindex")
        kit.call("GET", DOCUMENTS, params={"page": -1})
        kit.call("PATCH", f"{DOCUMENTS}/{document_id}", json={"docName": "Tên\x00lạ"})
        kit.call("PUT", f"{DOCUMENTS}/{document_id}/file", files={"file": ("a.exe", b"MZ" + b"\x00" * 100)})
    started = time.perf_counter()
    status_code, body = kit.call("GET", DOCUMENTS)
    assert status_code == 200, body
    assert time.perf_counter() - started < 5


def test_k02_sau_tai_len_cung_luc_khong_treo(kit: Kit) -> None:
    """Tám yêu cầu tải lên cùng lúc (nhiều hơn số kết nối của bể): yêu cầu nào cũng có phản hồi 202 trong 60 giây."""
    from concurrent.futures import ThreadPoolExecutor

    def upload(index: int) -> int:
        status_code, _body = kit.upload_bytes(f"t{index}.txt", f"Điều {index}. Quy định thử số {index}.".encode())
        return status_code

    started = time.perf_counter()
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(upload, range(8)))
    assert results == [202] * 8
    assert time.perf_counter() - started < 60
