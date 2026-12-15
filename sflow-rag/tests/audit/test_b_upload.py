"""Rà soát tải lên và quản lý tài liệu tri thức: định dạng, giới hạn tệp, tệp khó đọc, mã hoá, tên tệp, trần số đoạn,
hạn mức dung lượng, sửa thông tin, bảng tài liệu, quyền, xoá. Mỗi ca viết theo hành vi mong đợi — đỏ là có bug."""

import contextlib
import io
import threading
import time
import unicodedata
import zipfile
from typing import Any

import pytest
from openpyxl import Workbook
from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

from dev.be_stub.seed import load_seed
from sflow_rag.clients.http import CallContext
from sflow_rag.common.errors import AppError
from sflow_rag.ingestion.chunker import chunk_document
from sflow_rag.ingestion.extract import extract_document
from sflow_rag.ingestion.file_check import check_knowledge_file
from sflow_rag.ingestion.model import FileType
from sflow_rag.ingestion.text_tools import decode_text
from sflow_rag.knowledge import repository
from tests.audit.conftest import DOCUMENTS, HR_STAFF, TENANT, Kit
from tests.conftest import BuiltFiles
from tests.fixtures.rag.bad_files import _pdf_with_pages

pytestmark = pytest.mark.audit

VIETNAMESE_POLICY = (
    "Điều 1. Nghỉ phép năm\n"
    "Nhân viên chính thức được nghỉ mười hai ngày phép mỗi năm làm việc, hưởng nguyên lương.\n"
    "Điều 2. Nghỉ ốm\n"
    "Nhân viên nghỉ ốm phải nộp giấy xác nhận của cơ sở y tế trong vòng ba ngày làm việc.\n"
)
GB = 1024**3
"""Số byte của 1 GB."""

TONE_MARKS = {"̀", "́", "̃", "̉", "̣"}
"""Năm dấu thanh tiếng Việt — bảng mã Windows-1258 ghi dấu thanh thành ký tự tổ hợp đứng sau nguyên âm."""


def _cp1258(text: str) -> bytes:
    """Mã hoá Windows-1258 như Notepad cũ: nguyên âm có mũ, móc dựng sẵn; dấu thanh là ký tự tổ hợp."""
    parts: list[str] = []
    for character in unicodedata.normalize("NFC", text):
        try:
            character.encode("cp1258")
            parts.append(character)
        except UnicodeEncodeError:
            decomposed = unicodedata.normalize("NFD", character)
            base = unicodedata.normalize("NFC", "".join(mark for mark in decomposed if mark not in TONE_MARKS))
            parts.append(base + "".join(mark for mark in decomposed if mark in TONE_MARKS))
    return "".join(parts).encode("cp1258")


def _xlsx(rows_per_sheet: list[int]) -> bytes:
    workbook = Workbook(write_only=True)
    for index, rows in enumerate(rows_per_sheet):
        sheet = workbook.create_sheet(f"Trang {index + 1}")
        sheet.append(["Mã", "Tên"])
        for row in range(rows):
            sheet.append([row + 1, f"Dòng {row + 1}"])
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _pdf_text_then_figure() -> bytes:
    """PDF hai trang: trang 1 là chữ của quy chế, trang 2 là một hình sơ đồ kèm chú thích ngắn — tài liệu có chữ thật,
    không phải bản quét."""
    buffer = io.BytesIO()
    canvas = Canvas(buffer, pagesize=A4)
    canvas.drawString(72, 750, "Quy che cong tac phi: phu cap luu tru la 500.000 dong moi dem tai Ha Noi.")
    canvas.drawString(72, 730, "Nhan vien di cong tac nop bao cao trong 5 ngay lam viec sau khi ve.")
    canvas.showPage()
    canvas.drawImage(ImageReader(Image.new("RGB", (400, 300), "white")), 72, 400, width=400, height=300)
    canvas.drawString(72, 380, "So do 1")
    canvas.showPage()
    canvas.save()
    return buffer.getvalue()


def _xlsx_with_blank_formatted_rows(row_total: int) -> bytes:
    """Bảng tính một dòng dữ liệu nhưng trang tính khai `row_total` dòng ô trống — như bảng Excel kẻ khung sẵn tới cuối
    trang. Tệp nén chỉ vài MB."""
    template = _xlsx([1])
    source = zipfile.ZipFile(io.BytesIO(template))
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as target:
        for item in source.infolist():
            data = source.read(item.filename)
            if item.filename.endswith("sheet1.xml"):
                head, _, rest = data.decode().partition("<sheetData>")
                tail = rest.split("</sheetData>", 1)[1]
                blank = "".join(f'<row r="{n}"><c r="A{n}" s="0"/></row>' for n in range(3, row_total + 3))
                rows = rest.split("</sheetData>", 1)[0]
                data = (head + "<sheetData>" + rows + blank + "</sheetData>" + tail).encode()
            target.writestr(item, data)
    return buffer.getvalue()


# ---------------------------------------------------------------------------------------------- B01 · B02 · B03


@pytest.mark.parametrize("key", ["quy-che-nghi-phep", "cong-tac-phi", "noi-quy-lao-dong", "dinh-muc-van-phong-pham"])
def test_b01_moi_dinh_dang_tai_len_vao_hang_doi_roi_dung_duoc(kit: Kit, built_files: BuiltFiles, key: str) -> None:
    """PDF, DOCX, TXT, XLSX hợp lệ: 202 ở trạng thái chờ xử lý, chạy hàng đợi xong thì đã đánh chỉ mục."""
    document_id = kit.upload_path(built_files[(TENANT, key)])
    assert kit.rows("SELECT status FROM knowledge_documents WHERE id = %s", (document_id,)) == [("UPLOADED",)]
    assert kit.drain() == 1
    assert kit.rows("SELECT status FROM knowledge_documents WHERE id = %s", (document_id,)) == [("INDEXED",)]


def test_b02_pdf_dung_300_trang_duoc_nhan_301_trang_bi_chan() -> None:
    """Biên số trang: 300 trang nhận, 301 trang báo vượt giới hạn."""
    assert check_knowledge_file("a.pdf", _pdf_with_pages(300)).page_count == 300
    with pytest.raises(AppError) as caught:
        check_knowledge_file("a.pdf", _pdf_with_pages(301))
    assert caught.value.code == "MSG-120"


def test_b02_bang_tinh_dem_dong_tren_moi_trang_tinh() -> None:
    """10.000 dòng chia hai trang tính thì nhận; 10.001 dòng chia hai trang tính thì báo vượt giới hạn."""
    check_knowledge_file("a.xlsx", _xlsx([5000, 5000]))
    with pytest.raises(AppError) as caught:
        check_knowledge_file("a.xlsx", _xlsx([5000, 5001]))
    assert caught.value.code == "MSG-120"


def test_b03_tep_chi_co_khoang_trang_bi_tu_choi_ngay_khi_tai_len(kit: Kit) -> None:
    """Tệp chữ chỉ có khoảng trắng, xuống dòng là tệp rỗng — phải bị từ chối ngay lúc tải lên như tệp 0 byte, không
    được nhận vào hàng đợi rồi mới thất bại."""
    status_code, body = kit.upload_bytes("trong.txt", b"   \n\t \r\n   ")
    assert status_code == 400, body


@pytest.mark.parametrize(
    ("file_name", "content"),
    [
        ("chuong-trinh.pdf", b"MZ\x90\x00\x03\x00\x00\x00\x04\x00" + bytes(range(256)) * 4),
        ("ban-ghi.pdf", b"\x00\x00\x00\x18ftypmp42" + bytes(range(256)) * 4),
        ("quy-che.doc", bytes.fromhex("D0CF11E0A1B11AE1") + bytes(512)),
    ],
    ids=["exe-doi-duoi-pdf", "mp4-doi-duoi-pdf", "doc-doi-cu"],
)
def test_b03_tep_khong_dung_loai_bi_400(kit: Kit, file_name: str, content: bytes) -> None:
    """Tệp chương trình, video đổi đuôi, Word đời cũ: 400 tệp không hợp lệ, không vào kho."""
    status_code, body = kit.upload_bytes(file_name, content)
    assert status_code == 400, body
    assert body["error"]["code"] == "MSG-84"
    assert [path for path in kit.files_root.rglob("*") if path.is_file()] == []


# -------------------------------------------------------------------------------------------------- B04 · B05


def test_b04_pdf_co_chu_kem_mot_trang_hinh_khong_bi_coi_la_ban_quet() -> None:
    """Quy chế có chữ thật, thêm một trang sơ đồ chỉ có chú thích ngắn: vẫn bóc được chữ của trang có chữ. Chỉ PDF toàn
    ảnh quét mới thất bại vì "bản quét"."""
    document = extract_document(_pdf_text_then_figure(), FileType.PDF)
    assert any("500.000" in block.text for block in document.blocks)


def test_b04_bang_tinh_nhieu_dong_trong_kiem_xong_trong_vai_giay() -> None:
    """Bảng tính một dòng dữ liệu, trang tính kẻ khung sẵn 600.000 dòng trống (tệp nén vài MB): bước kiểm lúc tải lên
    chạy ngay trong yêu cầu nên phải xong trong vài giây, không giữ yêu cầu hàng chục giây."""
    content = _xlsx_with_blank_formatted_rows(600_000)
    started = time.perf_counter()
    check_knowledge_file("khung.xlsx", content)
    assert time.perf_counter() - started < 5


def test_b05_tep_chu_windows_1258_doc_dung_tieng_viet() -> None:
    """Tệp chữ lưu bằng bảng mã Windows-1258 giải mã ra đúng chữ tiếng Việt (so sau khi chuẩn hoá dựng sẵn)."""
    decoded = decode_text(_cp1258(VIETNAMESE_POLICY))
    assert decoded is not None
    assert unicodedata.normalize("NFC", decoded) == VIETNAMESE_POLICY


def test_b05_tep_chu_to_hop_duoc_chuan_hoa_ve_dung_san() -> None:
    """Tệp chữ gõ kiểu tổ hợp (NFD): đoạn lưu vào kho được chuẩn hoá về dạng dựng sẵn (NFC) như câu hỏi người dùng gõ,
    để tìm theo từ khoá và hiển thị trích dẫn khớp nhau."""
    content = unicodedata.normalize("NFD", VIETNAMESE_POLICY).encode()
    chunks = chunk_document(extract_document(content, FileType.TXT))
    assert chunks
    assert all(unicodedata.is_normalized("NFC", chunk.content) for chunk in chunks)


def test_b05_tim_doan_khong_dau_tim_ra_tai_lieu_go_kieu_to_hop(kit: Kit) -> None:
    """Danh sách đoạn tìm không phân biệt dấu: gõ "nghi phep" tìm ra đoạn của tệp gõ kiểu tổ hợp."""
    content = unicodedata.normalize("NFD", VIETNAMESE_POLICY).encode()
    status_code, body = kit.upload_bytes("nghi-phep.txt", content, {"docName": "Quy chế nghỉ phép"})
    assert status_code == 202, body
    kit.drain()
    status_code, body = kit.call("GET", f"{DOCUMENTS}/{body['data']['id']}/chunks", params={"q": "nghi phep"})
    assert status_code == 200, body
    assert body["data"], "tìm không dấu không ra đoạn nào"


# ------------------------------------------------------------------------------------------------------- B06


@pytest.mark.parametrize(
    "file_name",
    ["quy\x00che.txt", "quy\x07che\nmoi.txt", "..\\..\\..\\windows\\win.ini.txt", "Quy chế " + "dài " * 80 + ".txt"],
    ids=["ky-tu-nul", "ky-tu-dieu-khien", "duong-dan-nguoc", "ten-qua-255-byte"],
)
def test_b06_ten_tep_la_khong_gay_loi_500_va_luu_trong_thu_muc_doanh_nghiep(kit: Kit, file_name: str) -> None:
    """Tên tệp lạ: nhận (tên được làm sạch) hoặc báo 400 — không bao giờ 500; tệp lưu trong thư mục của doanh nghiệp."""
    status_code, body = kit.upload_bytes(file_name, VIETNAMESE_POLICY.encode())
    assert status_code in (202, 400), body
    stored = [path for path in kit.files_root.rglob("*") if path.is_file()]
    assert all(path.is_relative_to(kit.files_root / f"tenant_{TENANT}") for path in stored)
    if status_code == 202:
        names = kit.rows("SELECT file_name FROM knowledge_files")
        assert all(name.isprintable() for (name,) in names)


# ------------------------------------------------------------------------------------------------------- B08


def _small_doc_chunks(built_files: BuiltFiles, key: str) -> int:
    path = built_files[(TENANT, key)]
    file_type = FileType(path.suffix.removeprefix(".").upper())
    return len(chunk_document(extract_document(path.read_bytes(), file_type)))


def test_b08_hai_tai_lieu_xu_ly_song_song_khong_cung_lach_qua_tran_so_doan(
    kit: Kit, built_files: BuiltFiles, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Hai bản sao rag-service cùng xử lý hai tài liệu, mỗi tài liệu vừa trần khi đứng riêng nhưng cộng lại vượt trần:
    sau khi cả hai chạy xong, tổng số đoạn đang dùng không được vượt trần của gói."""
    first = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    second = kit.upload_path(built_files[(TENANT, "du-lich-he")])
    needed = _small_doc_chunks(built_files, "noi-quy-lao-dong") + _small_doc_chunks(built_files, "du-lich-he")
    limit = needed - 1
    package = kit.context.package_of(TENANT).model_copy(update={"max_knowledge_chunks": limit})
    pipeline: Any = kit.context.indexing._handler  # bộ xử lý một việc dùng chung của bộ chạy nền
    monkeypatch.setattr(pipeline, "_package_of", lambda _code: package)
    both_checked = threading.Barrier(2, timeout=30)
    original_embed = pipeline._embed

    def embed_after_both_checked(*args: Any) -> Any:
        both_checked.wait()  # cả hai đã qua bước kiểm trần rồi mới nhúng, như hai bản sao chạy cùng lúc
        return original_embed(*args)

    monkeypatch.setattr(pipeline, "_embed", embed_after_both_checked)

    from sflow_rag.indexing.queue import claim_next

    def run_one() -> None:
        with kit.context.open_tenant_connection(TENANT) as connection:
            job = claim_next(connection)
        assert job is not None
        pipeline(TENANT, job)

    threads = [threading.Thread(target=run_one) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(60)
    used = kit.rows("SELECT COALESCE(SUM(chunk_count), 0) FROM knowledge_documents WHERE active_file_id IS NOT NULL")
    statuses = kit.rows("SELECT id, status FROM knowledge_documents WHERE id IN (%s, %s) ORDER BY id", (first, second))
    assert used[0][0] <= limit, f"vượt trần {limit}: đang dùng {used[0][0]} đoạn; trạng thái {statuses}"


# ------------------------------------------------------------------------------------------------------- B09


def test_b09_hai_lan_tai_len_dong_thoi_khong_cung_lach_qua_han_muc_dung_luong(
    kit: Kit, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Hai yêu cầu tải lên cùng lúc, mỗi tệp vừa với phần dung lượng còn lại nhưng cộng lại vượt: chỉ một tệp được
    nhận."""
    size = 40_000
    real_bytes = repository.knowledge_bytes
    attachments = load_seed().tenants[TENANT].ticket_attachment_bytes
    # Kho đã dùng gần đủ 1 GB: phần còn lại chứa vừa một tệp rưỡi
    already_used = GB - attachments - size - size // 2
    both_read = threading.Barrier(2, timeout=3)

    def knowledge_bytes_then_wait(connection: Any) -> int:
        value: int = real_bytes(connection) + already_used
        # Hai yêu cầu cùng đọc dung lượng đã dùng trước khi một trong hai kịp ghi. Mã có khoá thì yêu cầu sau chờ yêu
        # cầu trước ghi xong mới đọc được — rào không đủ hai bên là đúng
        with contextlib.suppress(threading.BrokenBarrierError):
            both_read.wait()
        return value

    monkeypatch.setattr(repository, "knowledge_bytes", knowledge_bytes_then_wait)
    _use_storage_limit(kit, monkeypatch, 1)
    results: list[int] = []

    def upload(index: int) -> None:
        content = (VIETNAMESE_POLICY + "x" * (size - len(VIETNAMESE_POLICY.encode()) - 10) + f"{index:010d}").encode()
        status_code, _body = kit.upload_bytes(f"tep-{index}.txt", content[:size])
        results.append(status_code)

    threads = [threading.Thread(target=upload, args=(index,)) for index in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(60)
    assert sorted(results) == [202, 429], results


def test_b09_het_dung_luong_van_xem_va_tai_duoc_tai_lieu_cu(
    kit: Kit, built_files: BuiltFiles, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Hết dung lượng thì chặn ghi, không chặn đọc: tải lên mới 429; bảng tài liệu và tải tệp gốc vẫn 200."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    real_bytes = repository.knowledge_bytes
    monkeypatch.setattr(repository, "knowledge_bytes", lambda connection: real_bytes(connection) + GB)
    _use_storage_limit(kit, monkeypatch, 1)
    assert kit.upload_bytes("moi.txt", VIETNAMESE_POLICY.encode())[0] == 429
    assert kit.call("GET", DOCUMENTS)[0] == 200
    assert kit.client.get(f"{DOCUMENTS}/{document_id}/file", headers=_bearer(1)).status_code == 200


def _use_storage_limit(kit: Kit, monkeypatch: pytest.MonkeyPatch, limit_gb: int) -> None:
    """Gói của Minh Long đổi hạn mức dung lượng thành `limit_gb` GB."""
    tenant = kit.context.registry.get(TENANT, CallContext())
    package = tenant.package.model_copy(update={"storage_limit_gb": limit_gb})
    patched = tenant.model_copy(update={"package": package})
    monkeypatch.setattr(kit.context.registry, "get", lambda *_args, **_kwargs: patched)


def _bearer(user: int) -> dict[str, str]:
    from tests.support import bearer

    return bearer(TENANT, user)


# ------------------------------------------------------------------------------------------------------- B10


@pytest.mark.parametrize(
    ("name", "expected"),
    [("   ", 400), ("ab", 400), ("x" * 256, 400), ("<script>alert(1)</script>", 200), ("Quy\x00chế", 400)],
    ids=["toan-khoang-trang", "hai-ky-tu", "256-ky-tu", "the-html", "ky-tu-nul"],
)
def test_b10_sua_ten_kiem_hop_le_va_khong_loi_500(kit: Kit, built_files: BuiltFiles, name: str, expected: int) -> None:
    """Tên rỗng, quá ngắn, quá dài, có ký tự NUL → 400; tên có thẻ HTML lưu nguyên dạng chữ → 200."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    status_code, body = kit.call("PUT", f"{DOCUMENTS}/{document_id}", json={"docName": name})
    assert status_code == expected, body
    if expected == 200:
        assert body["data"]["docName"] == name


# ------------------------------------------------------------------------------------------------------- B11


def test_b11_bang_tai_lieu_tim_khong_dau_khong_coi_ky_tu_dac_biet_la_dai_dien(kit: Kit) -> None:
    """ "quy che luong" tìm ra "Quy chế lương"; "%", "_" chỉ khớp đúng ký tự đó; số liệu đầu trang là của cả kho."""
    for name in ("Quy chế lương", "Quy chế 100% thưởng", "Mẫu_biểu"):
        assert kit.upload_bytes("a.txt", VIETNAMESE_POLICY.encode(), {"docName": name})[0] == 202

    def names(q: str) -> list[str]:
        status_code, body = kit.call("GET", DOCUMENTS, params={"q": q})
        assert status_code == 200, body
        assert body["meta"]["summary"]["total"] == 3
        return sorted(row["docName"] for row in body["data"])

    assert names("quy che luong") == ["Quy chế lương"]
    assert names("%") == ["Quy chế 100% thưởng"]
    assert names("_") == ["Mẫu_biểu"]


@pytest.mark.parametrize(("page", "size"), [(-1, 20), (0, 0), (0, 10_000), (0, -5)])
def test_b11_phan_trang_ngoai_khoang_bao_400(kit: Kit, page: int, size: int) -> None:
    """Trang âm, cỡ trang 0, âm hoặc quá lớn: 400, không phải 500."""
    status_code, body = kit.call("GET", DOCUMENTS, params={"page": page, "size": size})
    assert status_code == 400, body


def test_b11_trang_vuot_so_trang_tra_rong(kit: Kit) -> None:
    """Trang vượt quá số trang có dữ liệu: 200 với danh sách rỗng."""
    kit.upload_bytes("a.txt", VIETNAMESE_POLICY.encode())
    status_code, body = kit.call("GET", DOCUMENTS, params={"page": 99})
    assert status_code == 200, body
    assert body["data"] == []


# ------------------------------------------------------------------------------------------------------- B12


def test_b12_nguoi_chi_duoc_hoi_tro_ly_bi_chan_moi_thao_tac_quan_ly_kho(kit: Kit, built_files: BuiltFiles) -> None:
    """Nhân viên chỉ có quyền hỏi trợ lý: tải lên, xem bảng, xem chi tiết, sửa, đổi phạm vi, thay tệp, xử lý lại, xem
    đoạn, xoá đều 403."""
    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    path = f"{DOCUMENTS}/{document_id}"
    upload = {"files": {"file": ("a.txt", VIETNAMESE_POLICY.encode())}, "data": {"meta": '{"docName": "Thử"}'}}
    replace = {"files": {"file": ("a.txt", VIETNAMESE_POLICY.encode())}}
    calls: list[tuple[str, str, dict[str, Any]]] = [
        ("POST", DOCUMENTS, upload),
        ("GET", DOCUMENTS, {}),
        ("GET", path, {}),
        ("PUT", path, {"json": {"docName": "Tên mới"}}),
        ("PUT", f"{path}/scope", {"json": {"scopeType": "ALL"}}),
        ("PUT", f"{path}/file", replace),
        ("POST", f"{path}/reindex", {}),
        ("GET", f"{path}/chunks", {}),
        ("DELETE", path, {}),
    ]
    statuses = {f"{method} {url}": kit.call(method, url, HR_STAFF, **kwargs)[0] for method, url, kwargs in calls}
    assert set(statuses.values()) == {403}, statuses


# ------------------------------------------------------------------------------------------------ B13 · B14


def test_b13_xoa_xong_tep_tren_dia_va_so_doan_trang_muc_dung_giam_dung(kit: Kit, built_files: BuiltFiles) -> None:
    """Xoá một tài liệu đã dùng được: tệp gốc trên đĩa được dọn, tải tệp gốc 404, số đoạn ở trang mức dùng giảm đúng."""
    keep = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    gone = kit.upload_path(built_files[(TENANT, "du-lich-he")])
    kit.drain()
    keep_chunks = kit.rows("SELECT chunk_count FROM knowledge_documents WHERE id = %s", (keep,))[0][0]
    stored_before = sorted(path for path in kit.files_root.rglob("*") if path.is_file())
    assert kit.call("DELETE", f"{DOCUMENTS}/{gone}")[0] == 200
    stored_after = sorted(path for path in kit.files_root.rglob("*") if path.is_file())
    assert len(stored_after) == len(stored_before) - 1
    assert kit.client.get(f"{DOCUMENTS}/{gone}/file", headers=_bearer(1)).status_code == 404
    status_code, body = kit.call("GET", "/api/t/ai/usage")
    assert status_code == 200, body
    assert body["data"]["chunkUsed"] == keep_chunks


def test_b14_xoa_hai_lan_id_khong_co_id_doanh_nghiep_khac_cung_mot_phan_hoi(kit: Kit, built_files: BuiltFiles) -> None:
    """Xoá lần hai, xoá id không tồn tại, xoá id của doanh nghiệp khác: cùng 404 và cùng nội dung lỗi."""
    mine = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    status_code, body = kit.upload_bytes("dv.txt", VIETNAMESE_POLICY.encode(), tenant="daiviet")
    assert status_code == 202, body
    other = body["data"]["id"]
    assert kit.call("DELETE", f"{DOCUMENTS}/{mine}")[0] == 200
    answers = [
        kit.call("DELETE", f"{DOCUMENTS}/{mine}"),
        kit.call("DELETE", f"{DOCUMENTS}/987654"),
        kit.call("DELETE", f"{DOCUMENTS}/{other if other != mine else other + 1}"),
    ]
    assert {status for status, _ in answers} == {404}
    assert len({(body["error"]["code"], body["error"]["message"]) for _, body in answers}) == 1


def test_b13_xoa_duoc_tai_lieu_dang_cho_thu_lai_sau_loi_tam_thoi(kit: Kit, built_files: BuiltFiles) -> None:
    """Tài liệu vừa gặp lỗi tạm thời và đang chờ tự thử lại (chưa có bộ chạy nền nào giữ nó): người quản trị vẫn xoá
    được, không phải chờ tới lượt thử kế tiếp."""
    from sflow_rag.llm.embedding import LlmTemporaryError

    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.embedder.fail_next(LlmTemporaryError("dịch vụ nhúng 503"))
    kit.drain()
    waiting = kit.rows(
        "SELECT status, next_attempt_at IS NOT NULL FROM knowledge_files WHERE document_id = %s", (document_id,)
    )
    assert waiting == [("UPLOADED", True)]
    status_code, body = kit.call("DELETE", f"{DOCUMENTS}/{document_id}")
    assert status_code == 200, body


def test_b13_xoa_duoc_tai_lieu_dang_dung_khi_ban_thay_dang_cho_han_muc_ngay(kit: Kit, built_files: BuiltFiles) -> None:
    """Tài liệu đang được trợ lý dùng; người quản trị thay tệp thì khoá mô hình hết hạn mức ngày, bản thay chờ tới mốc
    dịch vụ hẹn (20 giờ). Trong lúc đó không có gì đang chạy, nên người quản trị vẫn gỡ được tài liệu — bản cũ đang bị
    trợ lý trích dẫn không được kẹt lại gần một ngày."""
    from datetime import timedelta

    from sflow_rag.llm.embedding import LlmTemporaryError

    document_id = kit.upload_path(built_files[(TENANT, "noi-quy-lao-dong")])
    kit.drain()
    status_code, body = kit.call(
        "PUT", f"{DOCUMENTS}/{document_id}/file", files={"file": ("moi.txt", VIETNAMESE_POLICY.encode())}
    )
    assert status_code == 202, body
    kit.embedder.fail_next(
        LlmTemporaryError("hết hạn mức ngày", rate_limited=True, daily_quota=True, retry_after=timedelta(hours=20))
    )
    kit.drain()
    served = kit.rows(
        "SELECT COUNT(*) FROM knowledge_chunks c JOIN knowledge_documents d ON d.active_file_id = c.file_id "
        "WHERE d.id = %s",
        (document_id,),
    )[0][0]
    assert served > 0, "bản cũ phải còn đang phục vụ"
    status_code, body = kit.call("DELETE", f"{DOCUMENTS}/{document_id}")
    assert status_code == 200, body


def test_b13_tai_len_sau_khi_xoa_khong_con_tep_mo_coi(kit: Kit, built_files: BuiltFiles) -> None:
    """Sau chuỗi tải lên rồi xoá hết, thư mục của doanh nghiệp không còn tệp nào."""
    ids = [kit.upload_path(built_files[(TENANT, key)]) for key in ("noi-quy-lao-dong", "du-lich-he")]
    kit.drain()
    for document_id in ids:
        assert kit.call("DELETE", f"{DOCUMENTS}/{document_id}")[0] == 200
    assert [path for path in kit.files_root.rglob("*") if path.is_file()] == []


def test_b06_tai_ve_dung_ten_tep_tieng_viet(kit: Kit) -> None:
    """Tên tệp có dấu và khoảng trắng: tải về đúng tên (phần `filename*` mã hoá UTF-8)."""
    status_code, body = kit.upload_bytes("Quy chế nghỉ phép 2026.txt", VIETNAMESE_POLICY.encode())
    assert status_code == 202, body
    kit.drain()
    response = kit.client.get(f"{DOCUMENTS}/{body['data']['id']}/file", headers=_bearer(1))
    assert response.status_code == 200
    assert "Quy%20ch%E1%BA%BF%20ngh%E1%BB%89%20ph%C3%A9p%202026.txt" in response.headers["content-disposition"]
