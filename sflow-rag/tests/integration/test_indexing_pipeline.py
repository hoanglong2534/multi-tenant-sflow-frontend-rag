"""Đánh chỉ mục năm giai đoạn trên PostgreSQL thật với bộ nhúng giả: xong trọn, bản quét, vượt trần số đoạn, lỗi tạm
thời thử lại rồi hết lượt, quá tốc độ lùi rồi xong, thay tệp kích hoạt nguyên tử, tệp trùng nội dung không gọi nhúng,
tắt tiến trình giữa chừng rồi làm tiếp."""

import hashlib
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

import psycopg
import pytest

from dev.be_stub import app as stub_app
from sflow_rag.clients.schemas import TenantPackage
from sflow_rag.context import AppContext
from sflow_rag.indexing import store as store_module
from sflow_rag.indexing.pipeline import IndexingPipeline
from sflow_rag.indexing.queue import IndexJob, claim_next, requeue_interrupted
from sflow_rag.indexing.store import set_stage
from sflow_rag.indexing.worker import IndexingWorker
from sflow_rag.ingestion.model import IndexStage
from sflow_rag.knowledge.repository import NewDocument, NewFile, insert_document
from sflow_rag.llm.embedding import EmbeddingBatch, LlmTemporaryError
from sflow_rag.llm.fake import FakeEmbeddingProvider
from sflow_rag.storage.file_store import FileStore
from tests.conftest import BuiltFiles
from tests.db_server import DbServer
from tests.support import stub_context

TENANT = "minhlong"
FAKE_VERSION = "fake-embedding@768/c1"
LEAVE_POLICY_CHUNKS = 14
"""Số đoạn của quy chế nghỉ phép mẫu — đếm ở bước chia đoạn."""


@dataclass
class Harness:
    """Thành phần rag-service nối CSDL kiểm thử, bộ nhúng giả và bộ xử lý ngủ giả (ghi lại số giây lùi)."""

    context: AppContext
    embedder: FakeEmbeddingProvider
    db_server: DbServer
    slept: list[float]

    def pipeline(self, package_of: Callable[[str], TenantPackage] | None = None) -> IndexingPipeline:
        """Bộ xử lý dùng trần số đoạn thật của gói, hoặc gói thay thế cho ca thử vượt trần."""
        return IndexingPipeline(
            self.context.open_tenant_connection,
            self.context.files,
            self.embedder,
            package_of or self.context.package_of,
            self.context.platform.set_knowledge_chunk_count,
            batch_size=5,
            sleep=self.slept.append,
        )

    def drain(self, pipeline: IndexingPipeline | None = None) -> int:
        """Làm hết việc đang tới lượt của Minh Long bằng bộ xử lý đã cho."""
        worker = IndexingWorker(lambda: [TENANT], self.context.open_tenant_connection, pipeline or self.pipeline())
        return worker.drain(TENANT)

    def add_document(self, path: Path, name: str = "Tài liệu thử") -> int:
        """Lưu tệp vào kho và ghi tài liệu chờ xử lý như khi tải lên; trả khoá tài liệu."""
        content = path.read_bytes()
        url = self.context.files.save(TENANT, content, path.suffix)
        with self.context.open_tenant_connection(TENANT) as connection:
            return insert_document(
                connection,
                NewDocument(name, None, "ALL", None, None, uploaded_by=1),
                NewFile(path.name, url, path.suffix.removeprefix(".").upper(), len(content), None, _hash(content)),
            )

    def add_replacement(self, document_id: int, path: Path) -> None:
        """Ghi tệp thế hệ 2 chờ xử lý cho một tài liệu đã dùng được — như khi thay tệp."""
        content = path.read_bytes()
        url = self.context.files.save(TENANT, content, path.suffix)
        with self.context.open_tenant_connection(TENANT) as connection:
            connection.execute(
                "INSERT INTO knowledge_files (document_id, generation, file_name, file_url, file_type, file_size, "
                "content_hash, uploaded_by) VALUES (%s, 2, %s, %s, %s, %s, %s, 1)",
                (document_id, path.name, url, path.suffix.removeprefix(".").upper(), len(content), _hash(content)),
            )

    def rows(self, sql: str, params: tuple[object, ...] = ()) -> list[tuple[object, ...]]:
        """Đọc CSDL Minh Long bằng một kết nối riêng — như một yêu cầu khác đang chạy song song."""
        conninfo = self.db_server.tenant_conninfo(TENANT, f"tenant_{TENANT}")
        with psycopg.connect(conninfo) as connection:
            return connection.execute(sql, params).fetchall()


def _hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


@pytest.fixture
def harness(db_server: DbServer, tmp_path: Path) -> Iterator[Harness]:
    """CSDL Minh Long trống, kho tệp ở thư mục tạm, bộ nhúng giả đếm số lần gọi."""
    db_server.create_tenant(TENANT)
    embedder = FakeEmbeddingProvider()
    context = stub_context(embedder=embedder)
    context.files = FileStore(tmp_path)
    yield Harness(context=context, embedder=embedder, db_server=db_server, slept=[])
    context.close()


def _file_state(harness: Harness) -> list[tuple[object, ...]]:
    return harness.rows(
        "SELECT generation, status, current_stage, attempt_count, failure_reason, chunk_count, index_version "
        "FROM knowledge_files ORDER BY generation"
    )


def _runs(harness: Harness) -> list[tuple[object, ...]]:
    return harness.rows("SELECT attempt_no, result, stopped_stage, reason FROM knowledge_index_runs ORDER BY id")


def test_xong_tron_nam_giai_doan_tai_lieu_dung_duoc(harness: Harness, built_files: BuiltFiles) -> None:
    """Quy chế nghỉ phép PDF: tài liệu và tệp dùng được, 14 đoạn có vị trí mục, trang, véc-tơ 768 chiều, phiên bản chỉ
    mục; một lần thử thành công; mỗi lô nhúng một dòng nhật ký; platform-service nhận tổng số đoạn."""
    harness.add_document(built_files[(TENANT, "quy-che-nghi-phep")])
    assert harness.drain() == 1
    assert _file_state(harness) == [(1, "INDEXED", None, 1, None, LEAVE_POLICY_CHUNKS, FAKE_VERSION)]
    assert harness.rows("SELECT status, chunk_count FROM knowledge_documents") == [("INDEXED", LEAVE_POLICY_CHUNKS)]
    chunk = harness.rows(
        "SELECT section_path, page_from, page_to, vector_dims(embedding), embedding_model FROM knowledge_chunks "
        "WHERE seq = 6"
    )
    assert chunk == [("Chương II. Nghỉ hằng năm › Điều 5. Người làm chưa đủ 12 tháng", 1, 2, 768, FAKE_VERSION)]
    assert _runs(harness) == [(1, "SUCCESS", None, None)]
    logs = harness.rows("SELECT operation, key_source, result FROM llm_usage_logs")
    assert logs == [("DOCUMENT_EMBEDDING", "PLATFORM_KEY", "SUCCESS")] * 3
    assert stub_app.KNOWLEDGE_CHUNK_COUNTS[TENANT] == LEAVE_POLICY_CHUNKS


def test_ban_quet_that_bai_ngay_khong_goi_nhung(harness: Harness, built_files: BuiltFiles) -> None:
    """PDF bản quét: dừng ở bóc chữ, tệp và tài liệu thất bại vì bản quét, không thử lại, không gọi nhúng."""
    harness.add_document(built_files[(TENANT, "quyet-dinh-bo-nhiem")])
    harness.drain()
    assert _file_state(harness) == [(1, "FAILED", "EXTRACT", 1, "SCANNED", None, None)]
    assert harness.rows("SELECT status FROM knowledge_documents") == [("FAILED",)]
    assert _runs(harness) == [(1, "FAILED", "EXTRACT", "SCANNED")]
    assert harness.embedder.calls == 0


def test_tai_lieu_doc_luu_doan_bi_gan_co(harness: Harness, built_files: BuiltFiles) -> None:
    """Tài liệu độc vẫn dùng được, đoạn có câu ra lệnh được lưu kèm cờ."""
    harness.add_document(built_files[(TENANT, "du-lich-he")])
    harness.drain()
    assert harness.rows("SELECT COUNT(*) FROM knowledge_chunks WHERE flagged") == [(1,)]


def test_vuot_tran_so_doan_that_bai_kem_so_doan_can(harness: Harness, built_files: BuiltFiles) -> None:
    """Gói chỉ cho 10 đoạn, tài liệu cần 14 → thất bại vì vượt trần ở bước chia đoạn, tệp ghi số đoạn cần."""
    package = harness.context.package_of(TENANT).model_copy(update={"max_knowledge_chunks": 10})
    harness.add_document(built_files[(TENANT, "quy-che-nghi-phep")])
    harness.drain(harness.pipeline(package_of=lambda _code: package))
    assert _file_state(harness) == [(1, "FAILED", "CHUNK", 1, "CHUNK_LIMIT", LEAVE_POLICY_CHUNKS, None)]
    assert harness.embedder.calls == 0


def test_qua_toc_do_hai_lan_thi_lui_roi_xong_trong_cung_lan_thu(harness: Harness, built_files: BuiltFiles) -> None:
    """Dịch vụ báo quá tốc độ hai lần liền: lùi 2 rồi 4 giây, lần gọi thứ ba được — vẫn là lần thử thứ nhất; nhật
    ký ghi hai lần bị chặn."""
    harness.embedder.fail_next(*[LlmTemporaryError("429", rate_limited=True)] * 2)
    harness.add_document(built_files[(TENANT, "noi-quy-lao-dong")])
    harness.drain()
    assert harness.slept == [2.0, 4.0]
    assert _file_state(harness)[0][1:4] == ("INDEXED", None, 1)
    assert harness.rows("SELECT COUNT(*) FROM llm_usage_logs WHERE result = 'RATE_LIMITED'") == [(2,)]


def _due_now(harness: Harness) -> None:
    """Đưa mốc thử lại về hiện tại thay vì chờ 1–5 phút thật."""
    with harness.context.open_tenant_connection(TENANT) as connection:
        connection.execute("UPDATE knowledge_files SET next_attempt_at = now() WHERE status = 'UPLOADED'")


def test_loi_tam_thoi_hen_thu_lai_roi_lan_ke_xong(harness: Harness, built_files: BuiltFiles) -> None:
    """Dịch vụ nhúng lỗi tạm thời: tệp về hàng đợi, giữ giai đoạn nhúng, mốc thử lại sau khoảng 1 phút; tới mốc thì
    lần thử thứ hai xong."""
    harness.embedder.fail_next(LlmTemporaryError("503"))
    harness.add_document(built_files[(TENANT, "noi-quy-lao-dong")])
    harness.drain()
    assert _file_state(harness)[0][1:5] == ("UPLOADED", "EMBED", 1, None)
    delay = harness.rows("SELECT next_attempt_at - now() FROM knowledge_files")[0][0]
    assert 50 < delay.total_seconds() <= 60  # type: ignore[attr-defined]  # khoảng thời gian của PostgreSQL
    assert harness.rows("SELECT status FROM knowledge_documents") == [("UPLOADED",)]
    assert harness.drain() == 0
    _due_now(harness)
    harness.drain()
    assert _file_state(harness)[0][1:4] == ("INDEXED", None, 2)
    assert _runs(harness) == [(1, "RETRY", "EMBED", "SERVICE_BUSY"), (2, "SUCCESS", None, None)]


def test_het_han_muc_ngay_cho_dung_gio_hen_khong_lui_khong_tinh_lan_thu(
    harness: Harness, built_files: BuiltFiles
) -> None:
    """Khoá hết hạn mức ngày, dịch vụ hẹn 3 giờ: không lùi vài giây gọi lại, tệp về hàng đợi chờ đúng 3 giờ và lần thử
    không bị tính; lặp lại nhiều lần vẫn không thành thất bại; hạn mức mở lại thì xong ở lần thử thứ nhất."""
    daily = LlmTemporaryError("429 ngày", rate_limited=True, daily_quota=True, retry_after=timedelta(hours=3))
    harness.embedder.fail_next(daily, daily, daily, daily)
    harness.add_document(built_files[(TENANT, "noi-quy-lao-dong")])
    harness.drain()
    assert harness.slept == []
    assert _file_state(harness)[0][1:5] == ("UPLOADED", "EMBED", 0, None)
    delay = harness.rows("SELECT next_attempt_at - now() FROM knowledge_files")[0][0]
    assert 3 * 3600 - 60 < delay.total_seconds() <= 3 * 3600  # type: ignore[attr-defined]  # khoảng thời gian của PostgreSQL
    for _ in range(3):
        _due_now(harness)
        harness.drain()
    assert _file_state(harness)[0][1:5] == ("UPLOADED", "EMBED", 0, None)
    _due_now(harness)
    harness.drain()
    assert _file_state(harness)[0][1:4] == ("INDEXED", None, 1)
    assert [run[1] for run in _runs(harness)] == ["RETRY"] * 4 + ["SUCCESS"]


def test_ba_lan_loi_tam_thoi_thi_that_bai_vi_het_so_lan_thu(harness: Harness, built_files: BuiltFiles) -> None:
    """Lỗi tạm thời ở cả ba lần thử (kể cả lỗi bất ngờ của mã) → thất bại vì hết số lần thử, đủ ba dòng lịch sử."""
    harness.embedder.fail_next(LlmTemporaryError("503"), ValueError("lỗi bất ngờ"), LlmTemporaryError("503"))
    harness.add_document(built_files[(TENANT, "noi-quy-lao-dong")])
    for _ in range(3):
        harness.drain()
        _due_now(harness)
    assert _file_state(harness)[0][1:5] == ("FAILED", "EMBED", 3, "RETRY_EXHAUSTED")
    assert [run[1] for run in _runs(harness)] == ["RETRY", "RETRY", "FAILED"]
    assert harness.rows("SELECT status FROM knowledge_documents") == [("FAILED",)]


def test_thay_tep_truoc_khi_kich_hoat_chi_thay_ban_cu_sau_do_chi_thay_ban_moi(
    harness: Harness, built_files: BuiltFiles, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Tài liệu đang dùng nội quy lao động, thay bằng sổ tay nhân viên: ngay trước giao dịch kích hoạt, một kết nối
    khác chỉ thấy đoạn của bản cũ (đoạn mới đã ghi nhưng chưa ai thấy); sau kích hoạt chỉ thấy bản mới, dòng tệp cũ và
    tệp gốc cũ trên đĩa bị xoá."""
    document_id = harness.add_document(built_files[(TENANT, "noi-quy-lao-dong")])
    harness.drain()
    old_url = str(harness.rows("SELECT file_url FROM knowledge_files")[0][0])
    harness.add_replacement(document_id, built_files[("daiviet", "so-tay-nhan-vien")])
    visible_sql = """
        SELECT DISTINCT f.generation FROM knowledge_chunks c
        JOIN knowledge_files f ON f.id = c.file_id
        JOIN knowledge_documents d ON d.active_file_id = c.file_id
    """
    seen_before: list[tuple[object, ...]] = []
    written_before: list[object] = []
    real_activate = store_module.activate

    def activate_after_looking(
        connection: psycopg.Connection[tuple[object, ...]], job: IndexJob, chunk_count: int, version: str
    ) -> list[str]:
        seen_before.extend(harness.rows(visible_sql))
        written = harness.rows("SELECT COUNT(*) FROM knowledge_chunks WHERE file_id = %s", (job.file_id,))
        written_before.append(written[0][0])
        return real_activate(connection, job, chunk_count, version)

    monkeypatch.setattr(store_module, "activate", activate_after_looking)
    harness.drain()
    assert seen_before == [(1,)]
    assert written_before != [0]
    assert harness.rows(visible_sql) == [(2,)]
    assert [row[0] for row in _file_state(harness)] == [2]
    assert not harness.context.files.path_of(old_url).exists()


def test_tep_moi_trung_noi_dung_chep_vec_to_khong_goi_nhung(harness: Harness, built_files: BuiltFiles) -> None:
    """Thay bằng chính tệp đang dùng: không gọi dịch vụ nhúng, chép đủ đoạn và véc-tơ, tệp mới thành tệp đang dùng."""
    path = built_files[(TENANT, "noi-quy-lao-dong")]
    document_id = harness.add_document(path)
    harness.drain()
    calls = harness.embedder.calls
    chunk_count = harness.rows("SELECT chunk_count FROM knowledge_documents")[0][0]
    harness.add_replacement(document_id, path)
    harness.drain()
    assert harness.embedder.calls == calls
    assert _file_state(harness) == [(2, "INDEXED", None, 1, None, chunk_count, FAKE_VERSION)]
    assert harness.rows("SELECT COUNT(*) FROM knowledge_chunks") == [(chunk_count,)]


def test_tat_tien_trinh_giua_luc_nhung_khoi_dong_lai_lam_tiep(harness: Harness, built_files: BuiltFiles) -> None:
    """Tệp đã được nhận và đang ở bước nhúng thì tiến trình tắt: lúc khởi động xếp lại, lần chạy sau làm xong; lần
    chạy bị cắt ngang không tính lần thử nên vẫn là lần thử thứ nhất."""
    harness.add_document(built_files[(TENANT, "noi-quy-lao-dong")])
    with harness.context.open_tenant_connection(TENANT) as connection:
        job = claim_next(connection)
        assert job is not None
        set_stage(connection, job.file_id, IndexStage.EMBED)
    with harness.context.open_tenant_connection(TENANT) as connection:
        assert requeue_interrupted(connection, None) == 1
    harness.drain()
    assert _file_state(harness)[0][1:4] == ("INDEXED", None, 1)


class _SlowEmbedder(FakeEmbeddingProvider):
    """Bộ nhúng giả mà lần gọi đầu kéo mốc nhận việc lùi 20 phút (như nhúng rất lâu), lần gọi thứ hai chạy bộ quét bù
    15 phút từ một kết nối khác — như bộ chạy nền đang quét trong lúc việc vẫn chạy."""

    def __init__(self, harness: Harness) -> None:
        super().__init__()
        self.harness = harness
        self.requeued_while_running: int | None = None

    def embed_documents(self, texts: list[str]) -> EmbeddingBatch:
        if self.calls == 0:
            self.harness.rows("UPDATE knowledge_files SET claimed_at = now() - interval '20 minutes' RETURNING id")
        elif self.calls == 1:
            with self.harness.context.open_tenant_connection(TENANT) as connection:
                cutoff = datetime.now(UTC) - timedelta(minutes=15)
                self.requeued_while_running = requeue_interrupted(connection, cutoff)
        return super().embed_documents(texts)


def test_nhung_lau_van_lam_moi_moc_nhan_viec_khong_bi_xep_lai_giua_chung(
    harness: Harness, built_files: BuiltFiles
) -> None:
    """Quy chế nghỉ phép 14 đoạn, lô 5 đoạn: sau lô đầu mốc nhận việc được làm mới, nên bộ quét bù chạy giữa lô hai
    không xếp lại việc đang chạy; tài liệu xong ở lần thử thứ nhất."""
    embedder = _SlowEmbedder(harness)
    pipeline = IndexingPipeline(
        harness.context.open_tenant_connection,
        harness.context.files,
        embedder,
        harness.context.package_of,
        harness.context.platform.set_knowledge_chunk_count,
        batch_size=5,
    )
    harness.add_document(built_files[(TENANT, "quy-che-nghi-phep")])
    harness.drain(pipeline)
    assert embedder.requeued_while_running == 0
    assert _file_state(harness)[0][1:4] == ("INDEXED", None, 1)
    assert _runs(harness) == [(1, "SUCCESS", None, None)]


def test_bao_so_doan_cho_nen_tang_loi_khong_lam_hong_ket_qua(harness: Harness, built_files: BuiltFiles) -> None:
    """platform-service không nhận được tổng số đoạn → chỉ ghi nhật ký; tài liệu vẫn dùng được."""

    def broken_report(_code: str, _count: int) -> object:
        raise RuntimeError("platform-service không phản hồi")

    pipeline = IndexingPipeline(
        harness.context.open_tenant_connection,
        harness.context.files,
        harness.embedder,
        harness.context.package_of,
        broken_report,
        batch_size=20,
    )
    harness.add_document(built_files[(TENANT, "noi-quy-lao-dong")])
    harness.drain(pipeline)
    assert harness.rows("SELECT status FROM knowledge_documents") == [("INDEXED",)]
