"""Hàng đợi đánh chỉ mục và bộ chạy nền trên PostgreSQL thật: nhận việc theo thứ tự, hai luồng không nhận trùng,
việc chờ thử lại chưa tới lượt, xếp lại việc bỏ dở, mỗi doanh nghiệp một việc một lúc, khởi động lại thì làm tiếp."""

import threading
import time
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta

import pytest

from sflow_rag.context import AppContext
from sflow_rag.indexing import store
from sflow_rag.indexing.queue import MAX_INTERRUPTIONS, IndexJob, claim_next, requeue_interrupted
from sflow_rag.indexing.worker import IndexingWorker
from sflow_rag.ingestion.model import IndexStage
from sflow_rag.knowledge.repository import NewDocument, NewFile, insert_document
from sflow_rag.tenancy.pools import TenantConnection
from tests.db_server import DbServer
from tests.support import stub_context

TENANTS = ("minhlong", "daiviet")
WAIT_SECONDS = 15.0
"""Chờ tối đa bộ chạy nền làm xong các việc của một ca."""

HANDLER_SECONDS = 0.05
"""Thời gian giả lập xử lý một việc — đủ để hai luồng chạy chồng lên nhau."""


@pytest.fixture
def context(db_server: DbServer) -> Iterator[AppContext]:
    """CSDL hai doanh nghiệp dựng lại trống cho mỗi ca."""
    for code in TENANTS:
        db_server.create_tenant(code)
    app_context = stub_context()
    yield app_context
    app_context.close()


def _add_documents(context: AppContext, tenant: str, count: int) -> list[int]:
    """Thêm `count` tài liệu, mỗi tài liệu một tệp chờ xử lý; trả khoá tài liệu theo thứ tự thêm."""
    document_ids: list[int] = []
    with context.open_tenant_connection(tenant) as connection:
        for index in range(count):
            document = NewDocument(f"Tài liệu {index}", None, "ALL", None, None, uploaded_by=1)
            file = NewFile(f"tai-lieu-{index}.txt", f"tenant_{tenant}/knowledge/{index}.txt", "TXT", 10, None, "0" * 64)
            document_ids.append(insert_document(connection, document, file))
    return document_ids


def _statuses(context: AppContext, tenant: str) -> list[tuple[str, str, int]]:
    """(trạng thái tài liệu, trạng thái tệp, số lần thử) theo thứ tự tài liệu."""
    sql = """
        SELECT d.status, f.status, f.attempt_count FROM knowledge_documents d
        JOIN knowledge_files f ON f.document_id = d.id ORDER BY d.id
    """
    with context.open_tenant_connection(tenant) as connection:
        return [(str(a), str(b), int(str(c))) for a, b, c in connection.execute(sql).fetchall()]


def _finish(context: AppContext, tenant: str, job: IndexJob) -> None:
    """Đánh dấu một việc đã xong — vai hàm xử lý thật của bước đánh chỉ mục."""
    with context.open_tenant_connection(tenant) as connection:
        connection.execute("UPDATE knowledge_files SET status = 'INDEXED' WHERE id = %s", (job.file_id,))
        connection.execute(
            "UPDATE knowledge_documents SET status = 'INDEXED', active_file_id = %s WHERE id = %s",
            (job.file_id, job.document_id),
        )


def test_nhan_viec_theo_thu_tu_danh_dau_dang_xu_ly_va_tang_lan_thu(context: AppContext) -> None:
    """Việc tải lên trước được nhận trước; tệp và tài liệu chuyển đang xử lý, lần thử thành 1; hết việc thì `None`."""
    first, second = _add_documents(context, "minhlong", 2)
    with context.open_tenant_connection("minhlong") as connection:
        job = claim_next(connection)
    assert job is not None
    assert (job.document_id, job.attempt, job.file_type) == (first, 1, "TXT")
    assert _statuses(context, "minhlong") == [("PROCESSING", "PROCESSING", 1), ("UPLOADED", "UPLOADED", 0)]
    with context.open_tenant_connection("minhlong") as connection:
        assert claim_next(connection) is not None
        assert claim_next(connection) is None
    assert second > first


def test_hai_luong_cung_luc_khong_nhan_trung_viec(context: AppContext) -> None:
    """Luồng A nhận việc và còn giữ giao dịch; luồng B nhận cùng lúc được việc khác — dòng đang khoá bị bỏ qua."""
    _add_documents(context, "minhlong", 2)
    with context.open_tenant_connection("minhlong") as first, context.open_tenant_connection("minhlong") as second:
        job_a = claim_next(first)
        job_b = claim_next(second)
    assert job_a is not None
    assert job_b is not None
    assert job_a.file_id != job_b.file_id


def test_viec_cho_thu_lai_chua_toi_luot_thi_chua_nhan(context: AppContext) -> None:
    """Tệp có mốc thử lại ở tương lai nằm yên trong hàng đợi tới mốc đó."""
    _add_documents(context, "minhlong", 1)
    with context.open_tenant_connection("minhlong") as connection:
        connection.execute("UPDATE knowledge_files SET next_attempt_at = now() + interval '5 minutes'")
        assert claim_next(connection) is None
        connection.execute("UPDATE knowledge_files SET next_attempt_at = now() - interval '1 second'")
        assert claim_next(connection) is not None


def test_xep_lai_chi_viec_bo_do_qua_han_va_khong_tinh_lan_thu(context: AppContext) -> None:
    """Hai việc đang xử lý: việc nhận 20 phút trước được xếp lại (tài liệu về chờ xử lý, lần chạy bị cắt ngang không
    tính vào số lần thử), việc vừa nhận giữ nguyên. Xếp lại không mốc (lúc khởi động) thì xếp cả việc còn lại."""
    old_document, _ = _add_documents(context, "minhlong", 2)
    with context.open_tenant_connection("minhlong") as connection:
        claim_next(connection)
        claim_next(connection)
        connection.execute(
            "UPDATE knowledge_files SET claimed_at = now() - interval '20 minutes' WHERE document_id = %s",
            (old_document,),
        )
    with context.open_tenant_connection("minhlong") as connection:
        assert requeue_interrupted(connection, datetime.now(UTC) - timedelta(minutes=15)) == 1
    assert _statuses(context, "minhlong") == [("UPLOADED", "UPLOADED", 0), ("PROCESSING", "PROCESSING", 1)]
    with context.open_tenant_connection("minhlong") as connection:
        assert requeue_interrupted(connection, None) == 1
    assert _statuses(context, "minhlong") == [("UPLOADED", "UPLOADED", 0), ("UPLOADED", "UPLOADED", 0)]


def test_tep_lam_sap_tien_trinh_nam_lan_thi_that_bai_khong_xu_ly_lai_mai(context: AppContext) -> None:
    """Một tệp lần nào xử lý cũng làm tiến trình tắt giữa chừng: sau lần bị cắt ngang thứ 5, tệp và tài liệu thất bại
    vì hết số lần thử và không còn được nhận lại."""
    _add_documents(context, "minhlong", 1)
    for _ in range(MAX_INTERRUPTIONS):
        with context.open_tenant_connection("minhlong") as connection:
            assert claim_next(connection) is not None
        with context.open_tenant_connection("minhlong") as connection:
            requeue_interrupted(connection, None)
    assert _statuses(context, "minhlong") == [("FAILED", "FAILED", 1)]
    with context.open_tenant_connection("minhlong") as connection:
        reason = connection.execute("SELECT failure_reason FROM knowledge_files").fetchone()
        assert reason == ("RETRY_EXHAUSTED",)
        assert claim_next(connection) is None


def test_xep_lai_dong_dong_lich_su_dang_chay(context: AppContext) -> None:
    """Lần chạy bị cắt ngang ở bước nhúng: dòng lịch sử "đang chạy" được đóng thành "sẽ thử lại", ghi bước đã dừng
    và mốc kết thúc; tệp giữ giai đoạn đã dừng để giao diện hiện."""
    _add_documents(context, "minhlong", 1)
    with context.open_tenant_connection("minhlong") as connection:
        job = claim_next(connection)
        assert job is not None
        store.start_run(connection, job)
        store.set_stage(connection, job.file_id, IndexStage.EMBED)
    with context.open_tenant_connection("minhlong") as connection:
        requeue_interrupted(connection, None)
        run = connection.execute(
            "SELECT result, stopped_stage, reason, finished_at IS NOT NULL FROM knowledge_index_runs"
        ).fetchall()
        stage = connection.execute("SELECT current_stage FROM knowledge_files").fetchone()
    assert run == [("RETRY", "EMBED", "SERVICE_BUSY", True)]
    assert stage == ("EMBED",)


def _age_claim(connection: TenantConnection) -> None:
    """Kéo mốc nhận việc lùi 20 phút — như việc đã chạy rất lâu."""
    connection.execute("UPDATE knowledge_files SET claimed_at = now() - interval '20 minutes'")


def _requeue_stale(context: AppContext) -> int:
    """Chạy bộ quét bù 15 phút một lần trên Minh Long."""
    with context.open_tenant_connection("minhlong") as connection:
        return requeue_interrupted(connection, datetime.now(UTC) - timedelta(minutes=15))


def test_viec_dang_chay_lam_moi_moc_nhan_viec_thi_khong_bi_coi_la_bo_do(context: AppContext) -> None:
    """Việc nhận 20 phút trước nhưng vừa sang giai đoạn mới, hoặc vừa nhúng xong một lô, thì mốc nhận việc được làm
    mới — bộ quét bù 15 phút không xếp lại. Tệp không còn ở trạng thái đang xử lý thì không bị làm mới."""
    _add_documents(context, "minhlong", 1)
    with context.open_tenant_connection("minhlong") as connection:
        job = claim_next(connection)
        assert job is not None
    with context.open_tenant_connection("minhlong") as connection:
        _age_claim(connection)
        store.set_stage(connection, job.file_id, IndexStage.EMBED)
    assert _requeue_stale(context) == 0
    with context.open_tenant_connection("minhlong") as connection:
        _age_claim(connection)
        store.keep_claim(connection, job.file_id)
    assert _requeue_stale(context) == 0
    with context.open_tenant_connection("minhlong") as connection:
        connection.execute("UPDATE knowledge_files SET status = 'UPLOADED', claimed_at = NULL")
        store.keep_claim(connection, job.file_id)
        assert connection.execute("SELECT claimed_at FROM knowledge_files").fetchone() == (None,)


def test_thay_tep_khong_doi_trang_thai_tai_lieu_dang_dung_duoc(context: AppContext) -> None:
    """Tài liệu đã có tệp dùng được, tệp thế hệ 2 vào hàng đợi: nhận việc chỉ đổi tệp mới, tài liệu vẫn dùng được."""
    (document_id,) = _add_documents(context, "minhlong", 1)
    with context.open_tenant_connection("minhlong") as connection:
        job = claim_next(connection)
    assert job is not None
    _finish(context, "minhlong", job)
    with context.open_tenant_connection("minhlong") as connection:
        connection.execute(
            "INSERT INTO knowledge_files (document_id, generation, file_name, file_url, file_type, file_size, "
            "uploaded_by) VALUES (%s, 2, 'moi.txt', 'tenant_minhlong/knowledge/moi.txt', 'TXT', 5, 1)",
            (document_id,),
        )
        replacement = claim_next(connection)
        assert replacement is not None
        assert replacement.generation == 2
        status = connection.execute("SELECT status FROM knowledge_documents").fetchone()
    assert status == ("INDEXED",)


class _RecordingHandler:
    """Hàm xử lý thử: ghi lại việc đã làm, đo số việc chạy cùng lúc theo doanh nghiệp và tổng."""

    def __init__(self, context: AppContext, fail_first: bool = False) -> None:
        self.context = context
        self.fail_first = fail_first
        self.done: list[tuple[str, int]] = []
        self.max_parallel = 0
        self.max_parallel_per_tenant = 0
        self._active: dict[str, int] = {}
        self._lock = threading.Lock()

    def __call__(self, tenant: str, job: IndexJob) -> None:
        with self._lock:
            self._active[tenant] = self._active.get(tenant, 0) + 1
            self.max_parallel = max(self.max_parallel, sum(self._active.values()))
            self.max_parallel_per_tenant = max(self.max_parallel_per_tenant, self._active[tenant])
            should_fail = self.fail_first and not self.done
            self.done.append((tenant, job.file_id))
        try:
            time.sleep(HANDLER_SECONDS)
            if should_fail:
                raise RuntimeError("giả lập hàm xử lý lỗi bất ngờ")
            _finish(self.context, tenant, job)
        finally:
            with self._lock:
                self._active[tenant] -= 1


def _worker(context: AppContext, handler: _RecordingHandler, sweep_minutes: float = 2) -> IndexingWorker:
    return IndexingWorker(
        lambda: list(TENANTS),
        context.open_tenant_connection,
        handler,
        sweep_interval=timedelta(minutes=sweep_minutes),
    )


def _wait_until(condition: Callable[[], bool]) -> None:
    deadline = time.monotonic() + WAIT_SECONDS
    while time.monotonic() < deadline:
        if condition():
            return
        time.sleep(0.05)
    pytest.fail("Bộ chạy nền không làm xong việc trong thời gian chờ")


def test_bo_chay_nen_lam_het_viec_moi_doanh_nghiep_mot_viec_mot_luc(context: AppContext) -> None:
    """5 việc của Minh Long, 3 của Đại Việt: làm đủ 8 việc, mỗi việc đúng một lần; cùng lúc không quá 2 việc và
    không bao giờ 2 việc của cùng một doanh nghiệp."""
    _add_documents(context, "minhlong", 5)
    _add_documents(context, "daiviet", 3)
    handler = _RecordingHandler(context)
    worker = _worker(context, handler)
    worker.start()
    try:
        _wait_until(lambda: len(handler.done) == 8)
    finally:
        worker.stop()
    assert len(set(handler.done)) == 8
    assert handler.max_parallel <= 2
    assert handler.max_parallel_per_tenant == 1
    assert {status for status, _, _ in _statuses(context, "minhlong")} == {"INDEXED"}


def test_khoi_dong_lai_thi_lam_tiep_viec_dang_do(context: AppContext) -> None:
    """Một việc bị nhận rồi tiến trình tắt (còn đang xử lý): bộ chạy nền mới khởi động xếp lại và làm xong; lần bị cắt
    ngang không tính lần thử nên vẫn là lần thử thứ nhất."""
    _add_documents(context, "minhlong", 1)
    with context.open_tenant_connection("minhlong") as connection:
        assert claim_next(connection) is not None
    handler = _RecordingHandler(context)
    worker = _worker(context, handler)
    worker.start()
    try:
        _wait_until(lambda: len(handler.done) == 1)
    finally:
        worker.stop()
    assert _statuses(context, "minhlong") == [("INDEXED", "INDEXED", 1)]


def test_danh_thuc_khi_tai_len_khong_cho_lan_quet_bu(context: AppContext) -> None:
    """Chu kỳ quét bù 1 giờ: việc thêm sau khi khởi động vẫn được làm ngay nhờ lời đánh thức."""
    handler = _RecordingHandler(context)
    worker = _worker(context, handler, sweep_minutes=60)
    worker.start()
    try:
        time.sleep(0.3)  # để lần quét đầu lúc khởi động chạy xong, hàng đợi đang rỗng
        _add_documents(context, "daiviet", 1)
        worker.wake("daiviet")
        _wait_until(lambda: len(handler.done) == 1)
    finally:
        worker.stop()
    assert handler.done[0][0] == "daiviet"


def test_ham_xu_ly_loi_bat_ngo_khong_lam_dung_bo_chay_nen(context: AppContext) -> None:
    """Việc đầu lỗi bất ngờ: bộ chạy nền vẫn làm tiếp việc sau; việc lỗi nằm ở trạng thái đang xử lý chờ bị xếp lại."""
    _add_documents(context, "minhlong", 2)
    handler = _RecordingHandler(context, fail_first=True)
    worker = _worker(context, handler)
    worker.start()
    try:
        _wait_until(lambda: len(handler.done) == 2)
    finally:
        worker.stop()
    assert sorted(file for _, file, _ in _statuses(context, "minhlong")) == ["INDEXED", "PROCESSING"]
