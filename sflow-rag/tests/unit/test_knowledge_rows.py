"""Dựng dòng tài liệu từ bản ghi CSDL: tài liệu mới chờ xử lý, lỗi ở lần đầu, đang thay tệp, tên đã xoá."""

from datetime import UTC, datetime

from sflow_rag.clients.schemas import Directory, DirectoryDepartment, DirectoryUser
from sflow_rag.common.messages import Language
from sflow_rag.ingestion.model import FailureReason, IndexStage, ProcessingStatus
from sflow_rag.knowledge.repository import DocumentRecord, FileRecord
from sflow_rag.knowledge.rows import build_rows, directory_ids

CREATED = datetime(2026, 10, 28, 2, 0, tzinfo=UTC)
RETRY_AT = datetime(2026, 10, 28, 2, 5, tzinfo=UTC)

DIRECTORY = Directory(
    departments=[DirectoryDepartment(id=3, name="Khối Văn phòng", parent_id=1)],
    roles=[],
    users=[DirectoryUser(id=1, full_name="Lê Hoàng Yến")],
)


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
        "file_type": "PDF",
        "file_size": 1000,
        "status": "UPLOADED",
        "current_stage": None,
        "attempt_count": 0,
        "next_attempt_at": None,
        "failure_reason": None,
        "created_at": CREATED,
    }
    values.update(changes)
    return FileRecord(**values)  # type: ignore[arg-type]  # dựng bản ghi thử từ bảng giá trị


def test_tai_lieu_moi_cho_xu_ly_du_truong_va_ten_tu_org_service() -> None:
    """Tài liệu vừa tải lên: chờ xử lý, chưa lần thử nào, chưa có số đoạn, phạm vi và người tải mang tên thật."""
    row = build_rows([_document()], [_file()], {}, DIRECTORY, Language.VI)[0]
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
    row = build_rows([document], [file], {}, DIRECTORY, Language.VI)[0]
    assert row.failure is not None
    assert row.failure.reason is FailureReason.SCANNED
    assert row.failure.params == {"ten_tep": "Quy chế.pdf", "ten_tai_lieu": "Quy chế nghỉ phép"}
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
    row = build_rows([document], [active, waiting], {70: 2, 71: 5}, DIRECTORY, Language.VI)[0]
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
    vietnamese = build_rows([document], [_file()], {}, empty, Language.VI)[0]
    english = build_rows([document], [_file()], {}, empty, Language.EN)[0]
    assert vietnamese.scope.department is not None
    assert (vietnamese.scope.department.id, vietnamese.scope.department.name) == (99, "Đơn vị đã xoá")
    assert (english.uploaded_by.id, english.uploaded_by.name) == (42, "Deleted user")


def test_tai_lieu_khong_co_tep_bi_bo_qua() -> None:
    """Dữ liệu hỏng (tài liệu không có tệp nào) không làm hỏng cả trang."""
    assert build_rows([_document()], [], {}, DIRECTORY, Language.VI) == []


def test_gom_id_can_tra_ten_cho_ca_trang() -> None:
    """Một trang hai tài liệu: gom đơn vị, vai trò, người tải lên để gọi org-service một lần."""
    documents = [_document(), _document(id=8, scope_type="ROLE", scope_dept_id=None, scope_role_id=4, uploaded_by=2)]
    assert directory_ids(documents) == ({3}, {4}, {1, 2})
