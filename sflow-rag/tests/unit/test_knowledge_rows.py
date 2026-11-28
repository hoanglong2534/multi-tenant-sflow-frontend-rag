"""Dựng dòng tài liệu và chi tiết tài liệu từ bản ghi CSDL: tài liệu mới chờ xử lý, lỗi ở lần đầu kèm tham số câu báo
theo từng lý do, đang thay tệp, tên đã xoá, lịch sử các lần thử; tiêu đề lưu tệp gốc."""

from datetime import UTC, datetime

from sflow_rag.clients.schemas import Directory, DirectoryDepartment, DirectoryUser, TenantPackage
from sflow_rag.common.messages import Language
from sflow_rag.ingestion.model import FailureReason, IndexStage, ProcessingStatus
from sflow_rag.knowledge.api import content_disposition
from sflow_rag.knowledge.repository import DocumentRecord, FileRecord, RunRecord
from sflow_rag.knowledge.rows import RowContext, build_detail, build_rows, directory_ids
from sflow_rag.knowledge.schemas import RunResult

CREATED = datetime(2026, 10, 28, 2, 0, tzinfo=UTC)
RETRY_AT = datetime(2026, 10, 28, 2, 5, tzinfo=UTC)

DIRECTORY = Directory(
    departments=[DirectoryDepartment(id=3, name="Khối Văn phòng", parent_id=1)],
    roles=[],
    users=[DirectoryUser(id=1, full_name="Lê Hoàng Yến")],
)


PACKAGE = TenantPackage(
    package_code="ADVANCED",
    package_name="Nâng cao",
    ai_enabled=True,
    max_ai_calls_per_month=500,
    max_knowledge_chunks=5000,
    storage_limit_gb=5,
)


def _context(flagged: dict[int, int], directory: Directory, language: Language) -> RowContext:
    return RowContext(directory=directory, language=language, package=PACKAGE, used_chunks=4990, flagged_counts=flagged)


def _document(**changes: object) -> DocumentRecord:
    values: dict[str, object] = {
        "id": 7,
        "doc_name": "Quy chế nghỉ phép",
        "description": None,
        "scope_type": "DEPARTMENT",
        "scope_dept_id": 3,
        "scope_role_id": None,
        "status": "UPLOADED",
        "active_file_id": None,
        "chunk_count": None,
        "indexed_at": None,
        "uploaded_by": 1,
        "created_at": CREATED,
    }
    values.update(changes)
    return DocumentRecord(**values)  # type: ignore[arg-type]  # dựng bản ghi thử từ bảng giá trị


def _file(**changes: object) -> FileRecord:
    values: dict[str, object] = {
        "id": 70,
        "document_id": 7,
        "generation": 1,
        "file_name": "Quy chế.pdf",
        "file_url": "tenant_minhlong/knowledge/a.pdf",
        "file_type": "PDF",
        "file_size": 1000,
        "page_count": 3,
        "status": "UPLOADED",
        "current_stage": None,
        "attempt_count": 0,
        "next_attempt_at": None,
        "failure_reason": None,
        "chunk_count": None,
        "index_version": None,
        "created_at": CREATED,
    }
    values.update(changes)
    return FileRecord(**values)  # type: ignore[arg-type]  # dựng bản ghi thử từ bảng giá trị


def test_tai_lieu_moi_cho_xu_ly_du_truong_va_ten_tu_org_service() -> None:
    """Tài liệu vừa tải lên: chờ xử lý, chưa lần thử nào, chưa có số đoạn, phạm vi và người tải mang tên thật."""
    row = build_rows([_document()], [_file()], _context({}, DIRECTORY, Language.VI))[0]
    assert row.status is ProcessingStatus.UPLOADED
    assert (row.progress.stage, row.progress.attempt, row.progress.max_attempts) == (None, 0, 3)
    assert row.chunk_count is None
    assert row.failure is None
    assert row.replacement is None
    assert row.scope.department is not None
    assert row.scope.department.name == "Khối Văn phòng"
    assert row.uploaded_by.name == "Lê Hoàng Yến"
    assert row.file_name == "Quy chế.pdf"


def test_loi_o_lan_dau_dong_mang_ly_do_va_tham_so_cau_bao() -> None:
    """Tệp đầu tiên lỗi vì bản quét: dòng mang lý do, tên tệp, tên tài liệu để giao diện điền câu báo."""
    document = _document(status="FAILED")
    file = _file(status="FAILED", failure_reason="SCANNED", current_stage="EXTRACT", attempt_count=1)
    row = build_rows([document], [file], _context({}, DIRECTORY, Language.VI))[0]
    assert row.failure is not None
    assert row.failure.reason is FailureReason.SCANNED
    assert row.failure.params == {"tenTep": "Quy chế.pdf", "tenTaiLieu": "Quy chế nghỉ phép"}
    assert row.progress.stage is IndexStage.EXTRACT


def test_dang_thay_tep_dong_van_dung_duoc_va_co_ban_thay() -> None:
    """Có tệp đang phục vụ và một bản mới đang chờ thử lại: dòng vẫn dùng được, tên tệp là tệp đang phục vụ, đoạn
    gắn cờ đếm theo tệp đang phục vụ, bản thay mang tiến trình riêng."""
    document = _document(status="INDEXED", active_file_id=70, chunk_count=40, indexed_at=CREATED)
    active = _file(status="INDEXED", attempt_count=1)
    waiting = _file(
        id=71,
        generation=2,
        file_name="Quy chế 2027.pdf",
        current_stage="EMBED",
        attempt_count=1,
        next_attempt_at=RETRY_AT,
    )
    row = build_rows([document], [active, waiting], _context({70: 2, 71: 5}, DIRECTORY, Language.VI))[0]
    assert row.status is ProcessingStatus.INDEXED
    assert row.file_name == "Quy chế.pdf"
    assert row.flagged_chunk_count == 2
    assert row.failure is None
    assert row.progress.stage is None
    assert row.replacement is not None
    assert row.replacement.file_name == "Quy chế 2027.pdf"
    assert row.replacement.progress.next_retry_at == RETRY_AT


def test_don_vi_va_nguoi_dung_da_xoa_hien_ten_thay_theo_ngon_ngu() -> None:
    """org-service không còn biết đơn vị, người tải lên → tên thay đúng ngôn ngữ, giữ nguyên khoá."""
    document = _document(scope_dept_id=99, uploaded_by=42)
    empty = Directory(departments=[], roles=[], users=[])
    vietnamese = build_rows([document], [_file()], _context({}, empty, Language.VI))[0]
    english = build_rows([document], [_file()], _context({}, empty, Language.EN))[0]
    assert vietnamese.scope.department is not None
    assert (vietnamese.scope.department.id, vietnamese.scope.department.name) == (99, "Đơn vị đã xoá")
    assert (english.uploaded_by.id, english.uploaded_by.name) == (42, "Deleted user")


def test_tai_lieu_khong_co_tep_bi_bo_qua() -> None:
    """Dữ liệu hỏng (tài liệu không có tệp nào) không làm hỏng cả trang."""
    assert build_rows([_document()], [], _context({}, DIRECTORY, Language.VI)) == []


def test_gom_id_can_tra_ten_cho_ca_trang() -> None:
    """Một trang hai tài liệu: gom đơn vị, vai trò, người tải lên để gọi org-service một lần."""
    documents = [_document(), _document(id=8, scope_type="ROLE", scope_dept_id=None, scope_role_id=4, uploaded_by=2)]
    assert directory_ids(documents) == ({3}, {4}, {1, 2})


def test_vuot_tran_so_doan_tham_so_du_cho_cau_bao() -> None:
    """Tệp thất bại vì vượt trần: tham số có số đoạn đang dùng, trần và tên gói, số đoạn tệp cần."""
    document = _document(status="FAILED")
    file = _file(status="FAILED", failure_reason="CHUNK_LIMIT", current_stage="CHUNK", chunk_count=14)
    row = build_rows([document], [file], _context({}, DIRECTORY, Language.VI))[0]
    assert row.failure is not None
    assert row.failure.params == {
        "tenTep": "Quy chế.pdf",
        "tenTaiLieu": "Quy chế nghỉ phép",
        "hienTai": 4990,
        "tran": 5000,
        "tenGoi": "Nâng cao",
        "soDoan": 14,
    }


def test_qua_so_trang_neu_so_trang_theo_ngon_ngu() -> None:
    """Tệp quá cỡ: PDF nêu số trang, bảng tính (không lưu số dòng) nêu vượt trần — theo ngôn ngữ người gọi."""
    document = _document(status="FAILED")
    pdf = _file(status="FAILED", failure_reason="TOO_LARGE", page_count=300)
    sheet = _file(status="FAILED", failure_reason="TOO_LARGE", file_type="XLSX", page_count=None)
    pdf_row = build_rows([document], [pdf], _context({}, DIRECTORY, Language.VI))[0]
    sheet_row = build_rows([document], [sheet], _context({}, DIRECTORY, Language.EN))[0]
    assert pdf_row.failure is not None
    assert pdf_row.failure.params["soTrangHoacSoDong"] == "300 trang"
    assert sheet_row.failure is not None
    assert sheet_row.failure.params["soTrangHoacSoDong"] == "more than 10,000 rows"


def _run(**changes: object) -> RunRecord:
    values: dict[str, object] = {
        "file_id": 70,
        "attempt_no": 1,
        "started_at": CREATED,
        "finished_at": CREATED,
        "stopped_stage": None,
        "result": "SUCCESS",
        "reason": None,
    }
    values.update(changes)
    return RunRecord(**values)  # type: ignore[arg-type]  # dựng bản ghi thử từ bảng giá trị


def test_chi_tiet_co_dong_cho_thu_lai_o_dau_va_danh_dau_ban_thay() -> None:
    """Đang thay tệp, bản mới lỗi tạm và hẹn thử lại: lịch sử có dòng "chờ" lần 2 ở đầu, lần thử của bản mới đánh
    dấu là của bản thay, lần thử của tệp đang dùng thì không; phiên bản chỉ mục lấy từ tệp đang dùng."""
    document = _document(status="INDEXED", active_file_id=70, chunk_count=40, indexed_at=CREATED)
    active = _file(status="INDEXED", attempt_count=1, index_version="fake-embedding@768/c1")
    waiting = _file(id=71, generation=2, current_stage="EMBED", attempt_count=1, next_attempt_at=RETRY_AT)
    runs = [
        _run(file_id=71, started_at=RETRY_AT, result="RETRY", reason="SERVICE_BUSY", stopped_stage="EMBED"),
        _run(file_id=70),
    ]
    detail = build_detail(document, [active, waiting], runs, _context({}, DIRECTORY, Language.VI), "v-moi")
    assert [run.result for run in detail.runs] == [RunResult.WAITING, RunResult.RETRY, RunResult.SUCCESS]
    assert [run.for_replacement for run in detail.runs] == [True, True, False]
    assert (detail.runs[0].attempt, detail.runs[0].started_at) == (2, RETRY_AT)
    assert (detail.index_version, detail.current_index_version, detail.page_count) == (
        "fake-embedding@768/c1",
        "v-moi",
        3,
    )


def test_tai_lieu_chua_dung_duoc_khong_co_phien_ban_chi_muc() -> None:
    """Tài liệu lỗi ở lần đầu: lịch sử có lần thử lỗi hẳn, chưa có phiên bản chỉ mục, số trang lấy từ tệp lỗi."""
    document = _document(status="FAILED")
    file = _file(status="FAILED", failure_reason="UNREADABLE")
    detail = build_detail(document, [file], [_run(result="FAILED")], _context({}, DIRECTORY, Language.VI), "v")
    assert [run.result for run in detail.runs] == [RunResult.FAILED]
    assert (detail.index_version, detail.page_count) == (None, 3)


def test_tieu_de_luu_tep_giu_ten_goc_va_ban_khong_dau() -> None:
    """Tên tệp có dấu: bản dự phòng bỏ dấu giữ hoa thường, bỏ dấu nháy; bản UTF-8 mã hoá phần trăm đủ tên gốc."""
    header = content_disposition('Quy chế "Đặc biệt".pdf')
    assert header.startswith('attachment; filename="Quy che Dac biet.pdf"; ')
    assert header.endswith("filename*=UTF-8''Quy%20ch%E1%BA%BF%20%22%C4%90%E1%BA%B7c%20bi%E1%BB%87t%22.pdf")
