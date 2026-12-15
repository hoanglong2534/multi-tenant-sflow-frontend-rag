"""Đánh chỉ mục một tệp tri thức qua năm giai đoạn: bóc chữ → chia đoạn → nhúng → ghi chỉ mục → kích hoạt.

- Mỗi giai đoạn ghi ngay vào CSDL để giao diện thấy tiến trình; mỗi lần thử một dòng lịch sử.
- Lỗi cố định (bản quét, tệp hỏng, vượt trần số đoạn) → tệp thất bại, không thử lại.
- Lỗi tạm thời (dịch vụ mô hình quá tải, hết thời gian chờ, CSDL mất kết nối, lỗi bất ngờ) → về hàng đợi chờ 1 rồi 5
  phút; lần thử thứ 3 vẫn lỗi → thất bại vì hết số lần thử.
- Kích hoạt trong một giao dịch: trước đó câu hỏi chỉ thấy tệp cũ, sau đó chỉ thấy tệp mới.
- Doanh nghiệp có khoá riêng thì nhúng bằng khoá riêng, không qua bộ giới hạn tốc độ của khoá nền tảng; khoá riêng bị
  từ chối thì báo để ghi nhật ký hoạt động, không lùi về khoá nền tảng.
"""

import logging
import time
from collections.abc import Callable, Sequence
from contextlib import AbstractContextManager
from dataclasses import dataclass, replace
from datetime import timedelta

from sflow_rag.clients.schemas import TenantPackage
from sflow_rag.indexing import store
from sflow_rag.indexing.queue import MAX_ATTEMPTS, IndexJob
from sflow_rag.ingestion.chunker import chunk_document
from sflow_rag.ingestion.extract import extract_document
from sflow_rag.ingestion.limits import CHUNKER_VERSION
from sflow_rag.ingestion.model import Chunk, ExtractedDocument, ExtractionError, FailureReason, IndexStage
from sflow_rag.llm.embedding import (
    EmbeddingProvider,
    LlmPermanentError,
    LlmTemporaryError,
    index_version,
    usage_result_of,
)
from sflow_rag.llm.keys import KeySource
from sflow_rag.llm.rate_limit import MinuteRateLimiter
from sflow_rag.storage.file_store import FileStore
from sflow_rag.tenancy.llm_usage_log import UsageLog, elapsed_ms, record_usage
from sflow_rag.tenancy.pools import TenantConnection

logger = logging.getLogger(__name__)

RETRY_DELAYS = (timedelta(minutes=1), timedelta(minutes=5))
"""Chờ trước lần thử thứ 2 và thứ 3."""

RATE_LIMIT_BACKOFF_SECONDS = (2.0, 4.0)
"""Gặp giới hạn tốc độ giữa chừng thì lùi chừng này giây rồi gọi lại lô đó, trước khi coi là lỗi tạm thời."""

SERVICE_BUSY = "SERVICE_BUSY"
"""Lý do của lần thử dừng vì lỗi tạm thời."""


class IndexingFailedError(Exception):
    """Lỗi cố định của tệp — thất bại luôn, không thử lại."""

    def __init__(self, reason: FailureReason, detail: str, chunk_count: int | None = None) -> None:
        super().__init__(f"{reason}: {detail}")
        self.reason = reason
        self.detail = detail
        self.chunk_count = chunk_count
        """Số đoạn tệp cần, khi thất bại vì vượt trần — để giao diện điền câu báo."""


@dataclass
class _Progress:
    """Lần thử đang chạy: dòng lịch sử và giai đoạn hiện tại."""

    run_id: int
    stage: IndexStage = IndexStage.EXTRACT


@dataclass(frozen=True)
class EmbeddingChoice:
    """Bộ nhúng dùng cho một doanh nghiệp và nguồn khoá của nó."""

    embedder: EmbeddingProvider
    key_source: KeySource


class IndexingPipeline:
    """Hàm xử lý một việc của bộ chạy nền — gọi như hàm: `pipeline(mã doanh nghiệp, việc)`."""

    def __init__(
        self,
        open_connection: Callable[[str], AbstractContextManager[TenantConnection]],
        files: FileStore,
        embedder: EmbeddingProvider,
        package_of: Callable[[str], TenantPackage],
        report_chunk_total: Callable[[str, int], object],
        *,
        batch_size: int,
        limiter: MinuteRateLimiter | None = None,
        sleep: Callable[[float], None] = time.sleep,
        embedder_of: Callable[[str], EmbeddingChoice] | None = None,
        report_rejected_key: Callable[[str], None] | None = None,
    ) -> None:
        """`embedder` là bộ nhúng bằng khoá nền tảng; `package_of` đọc gói của doanh nghiệp (trần số đoạn);
        `report_chunk_total` báo tổng số đoạn cho platform-service; `embedder_of` chọn bộ nhúng theo khoá của doanh
        nghiệp (bỏ trống = luôn dùng khoá nền tảng); `report_rejected_key` được gọi khi dịch vụ từ chối khoá riêng;
        `sleep` chỉ để kiểm thử chạy nhanh."""
        self._open = open_connection
        self._files = files
        self._embedder = embedder
        self._package_of = package_of
        self._report_chunk_total = report_chunk_total
        self._batch_size = batch_size
        self._limiter = limiter
        self._sleep = sleep
        self._embedder_of = embedder_of
        self._report_rejected_key = report_rejected_key
        self.index_version = index_version(embedder.model_id, CHUNKER_VERSION)
        """Phiên bản chỉ mục hiện hành — ghi vào mỗi tệp, mỗi đoạn."""

    def __call__(self, tenant_code: str, job: IndexJob) -> None:
        """Xử lý trọn một việc; mọi kết quả (xong, thử lại, thất bại) đều ghi vào CSDL trước khi trả về.

        Lượt chạy quá lâu bị bộ quét bù coi là bỏ dở và giao cho lượt khác thì dừng ngay ở lần ghi kế tiếp, không ghi
        gì — kết quả là của lượt mới.
        """
        with self._open(tenant_code) as connection:
            progress = _Progress(run_id=store.start_run(connection, job))
        job = replace(job, run_id=progress.run_id)
        try:
            self._run_job(tenant_code, job, progress)
        except store.ClaimLostError as lost:
            logger.warning("Dừng lượt đánh chỉ mục của doanh nghiệp %s: %s", tenant_code, lost)

    def _run_job(self, tenant_code: str, job: IndexJob, progress: "_Progress") -> None:
        try:
            self._run_stages(tenant_code, job, progress)
        except store.ClaimLostError:
            raise
        except IndexingFailedError as failure:
            self._fail(tenant_code, job, progress, failure)
        except LlmTemporaryError as error:
            if error.daily_quota:
                self._wait_for_quota(tenant_code, job, progress, error)
            else:
                self._retry_later(tenant_code, job, progress, str(error))
        except Exception as error:
            # Lỗi bất ngờ cũng tính một lần thử, để lỗi lặp lại cuối cùng thành thất bại thay vì treo ở trạng thái
            # đang xử lý
            logger.exception("Đánh chỉ mục tệp %s của doanh nghiệp %s lỗi", job.file_id, tenant_code)
            self._retry_later(tenant_code, job, progress, str(error))

    def _run_stages(self, tenant_code: str, job: IndexJob, progress: _Progress) -> None:
        with self._open(tenant_code) as connection:
            context = store.load_job_context(connection, job.file_id)
        if context is None:
            logger.info("Tệp %s của doanh nghiệp %s không còn — bỏ việc", job.file_id, tenant_code)
            return  # tài liệu bị xoá cùng dòng lịch sử, không còn gì để ghi
        self._enter(tenant_code, job, progress, IndexStage.EXTRACT)
        extracted = self._extract(job)
        self._enter(tenant_code, job, progress, IndexStage.CHUNK)
        chunks = chunk_document(extracted)
        self._check_chunk_room(tenant_code, job, len(chunks))
        self._enter(tenant_code, job, progress, IndexStage.EMBED)
        reuse_from = context.active_file_id if context.can_reuse_active(self.index_version) else None
        vectors = [] if reuse_from is not None else self._embed(tenant_code, job, context.doc_name, chunks)
        self._enter(tenant_code, job, progress, IndexStage.INDEX)
        chunk_count = self._index(tenant_code, job, reuse_from, chunks, vectors)
        self._enter(tenant_code, job, progress, IndexStage.ACTIVATE)
        self._activate(tenant_code, job, progress, chunk_count)

    def _enter(self, tenant_code: str, job: IndexJob, progress: _Progress, stage: IndexStage) -> None:
        progress.stage = stage
        with self._open(tenant_code) as connection:
            store.hold_claim(connection, job)
            store.set_stage(connection, job.file_id, stage)

    def _extract(self, job: IndexJob) -> ExtractedDocument:
        try:
            content = self._files.read(job.file_url)
        except OSError as error:
            raise IndexingFailedError(FailureReason.UNREADABLE, f"không đọc được tệp gốc: {error}") from error
        try:
            return extract_document(content, job.file_type)
        except ExtractionError as error:
            raise IndexingFailedError(error.reason, error.detail) from error

    def _check_chunk_room(self, tenant_code: str, job: IndexJob, needed: int) -> None:
        """Tổng số đoạn của kho (trừ chính tài liệu này nếu đang thay tệp) cộng số đoạn mới không được vượt trần."""
        with self._open(tenant_code) as connection:
            failure = self._chunk_limit_failure(tenant_code, connection, job, needed)
        if failure is not None:
            raise failure

    def _chunk_limit_failure(
        self, tenant_code: str, connection: TenantConnection, job: IndexJob, needed: int
    ) -> IndexingFailedError | None:
        """Lỗi vượt trần khi thêm `needed` đoạn của tài liệu này; `None` khi còn chỗ hoặc gói không có trần."""
        limit = self._package_of(tenant_code).max_knowledge_chunks
        if limit is None:
            return None
        used = store.active_chunk_total(connection, except_document_id=job.document_id)
        if used + needed <= limit:
            return None
        detail = f"kho đã dùng {used}/{limit} đoạn, tệp cần {needed}"
        return IndexingFailedError(FailureReason.CHUNK_LIMIT, detail, chunk_count=needed)

    def _embed(self, tenant_code: str, job: IndexJob, doc_name: str, chunks: Sequence[Chunk]) -> list[list[float]]:
        """Nhúng theo lô bằng khoá doanh nghiệp đang dùng; mỗi lô một dòng nhật ký mức dùng."""
        choice = self._choose_embedder(tenant_code)
        vectors: list[list[float]] = []
        for start in range(0, len(chunks), self._batch_size):
            batch = [chunk.embedding_text(doc_name) for chunk in chunks[start : start + self._batch_size]]
            vectors.extend(self._embed_batch(tenant_code, job, batch, choice))
        return vectors

    def _choose_embedder(self, tenant_code: str) -> EmbeddingChoice:
        """Bộ nhúng theo khoá của doanh nghiệp. Khoá riêng không giải mã được thì báo như khoá bị từ chối và tính một
        lần thử lỗi tạm thời — người quản trị sửa khoá được."""
        if self._embedder_of is None:
            return EmbeddingChoice(self._embedder, KeySource.PLATFORM_KEY)
        try:
            return self._embedder_of(tenant_code)
        except LlmPermanentError as error:
            self._key_rejected(tenant_code)
            raise LlmTemporaryError(str(error)) from error

    def _embed_batch(
        self, tenant_code: str, job: IndexJob, texts: list[str], choice: EmbeddingChoice
    ) -> list[list[float]]:
        """Một lô qua bộ giới hạn tốc độ; gặp giới hạn tốc độ thì lùi vài giây rồi gọi lại, hết lượt lùi mới báo lỗi."""
        backoffs = list(RATE_LIMIT_BACKOFF_SECONDS)
        while True:
            try:
                return self._call_embedder(tenant_code, job, texts, choice)
            except LlmTemporaryError as error:
                # Hết hạn mức ngày thì lùi vài giây cũng không được gì
                if not error.rate_limited or error.daily_quota or not backoffs:
                    raise
                self._sleep(backoffs.pop(0))

    def _call_embedder(
        self, tenant_code: str, job: IndexJob, texts: list[str], choice: EmbeddingChoice
    ) -> list[list[float]]:
        """Một lần gọi dịch vụ nhúng kèm một dòng nhật ký mức dùng, dù thành công hay lỗi. Bộ giới hạn tốc độ chỉ áp
        cho khoá nền tảng — khoá riêng có hạn mức của riêng doanh nghiệp."""
        if self._limiter is not None and choice.key_source is KeySource.PLATFORM_KEY:
            self._limiter.acquire(len(texts))
        started = time.monotonic()
        try:
            result = choice.embedder.embed_documents(texts)
        except LlmTemporaryError as error:
            self._log_usage(tenant_code, job, choice, (0, started, usage_result_of(error)))
            raise
        except LlmPermanentError as error:
            # Khoá sai, mô hình sai là lỗi cấu hình người quản trị sửa được — tính như lỗi tạm thời
            self._log_usage(tenant_code, job, choice, (0, started, "FAILED"))
            if choice.key_source is KeySource.TENANT_KEY:
                self._key_rejected(tenant_code)
            raise LlmTemporaryError(str(error)) from error
        self._log_usage(tenant_code, job, choice, (result.input_tokens, started, "SUCCESS"))
        return result.vectors

    def _key_rejected(self, tenant_code: str) -> None:
        if self._report_rejected_key is not None:
            self._report_rejected_key(tenant_code)

    def _log_usage(
        self, tenant_code: str, job: IndexJob, choice: EmbeddingChoice, outcome: tuple[int, float, str]
    ) -> None:
        """Ghi nhật ký một lần gọi nhúng và làm mới mốc nhận việc — bước nhúng có thể kéo dài nhiều phút, việc
        đang chạy không được bị coi là bỏ dở. `outcome` = (số token, mốc bắt đầu, kết quả)."""
        tokens, started, result = outcome
        log = UsageLog(
            operation="DOCUMENT_EMBEDDING",
            model=choice.embedder.model_id,
            key_source=choice.key_source.value,
            latency_ms=elapsed_ms(started),
            result=result,
            file_id=job.file_id,
            input_tokens=tokens,
        )
        with self._open(tenant_code) as connection:
            record_usage(connection, log)  # lượt gọi đã tốn dù lượt chạy còn giữ việc hay không
            still_mine = store.owns_claim(connection, job)
            if still_mine:
                store.keep_claim(connection, job.file_id)
        if not still_mine:
            raise store.ClaimLostError(f"tệp {job.file_id}: lần chạy {job.run_id} đã bị giao cho lượt khác")

    def _index(
        self,
        tenant_code: str,
        job: IndexJob,
        reuse_from: int | None,
        chunks: Sequence[Chunk],
        vectors: Sequence[list[float]],
    ) -> int:
        """Ghi đoạn của tệp mới. `reuse_from` là tệp đang phục vụ có nội dung giống hệt — khi có thì chép đoạn và véc-tơ
        của nó thay vì ghi mới. Trả số đoạn đã ghi."""
        with self._open(tenant_code) as connection:
            store.hold_claim(connection, job)
            if reuse_from is not None:
                return store.copy_chunks(connection, reuse_from, job.file_id)
            store.write_chunks(connection, job.file_id, chunks, vectors, self.index_version)
            return len(chunks)

    def _activate(self, tenant_code: str, job: IndexJob, progress: _Progress, chunk_count: int) -> None:
        """Một giao dịch: tệp mới thành tệp đang phục vụ, tệp cũ bị xoá, lần thử thành công. Sau khi xác nhận mới xoá
        tệp gốc cũ trên đĩa và báo tổng số đoạn cho platform-service.

        Trần số đoạn được kiểm lại dưới khoá kho tri thức: lần kiểm ở bước chia đoạn không giữ khoá, nên việc khác chạy
        song song có thể đã kích hoạt trước. Vượt trần thì bỏ các đoạn vừa ghi và báo thất bại.
        """
        with self._open(tenant_code) as connection:
            store.hold_claim(connection, job)
            store.lock_knowledge_quota(connection)
            failure = self._chunk_limit_failure(tenant_code, connection, job, chunk_count)
            if failure is None:
                old_urls = store.activate(connection, job, chunk_count, self.index_version)
                store.finish_run(connection, progress.run_id, "SUCCESS")
                total = store.active_chunk_total(connection)
            else:
                store.discard_chunks(connection, job.file_id)
        if failure is not None:
            raise failure
        for url in old_urls:
            self._files.delete(url)
        try:
            self._report_chunk_total(tenant_code, total)
        except Exception as error:
            # Con số chỉ phục vụ màn giám sát của nền tảng; trần số đoạn do rag-service tự kiểm trên bảng của mình
            logger.warning("Không báo được số đoạn tri thức của doanh nghiệp %s: %s", tenant_code, error)

    def _fail(self, tenant_code: str, job: IndexJob, progress: _Progress, failure: IndexingFailedError) -> None:
        with self._open(tenant_code) as connection:
            store.hold_claim(connection, job)
            store.mark_failed(connection, job, failure.reason, progress.stage, failure.detail, failure.chunk_count)
            store.finish_run(connection, progress.run_id, "FAILED", progress.stage, failure.reason)

    def _retry_later(self, tenant_code: str, job: IndexJob, progress: _Progress, detail: str) -> None:
        """Lần thử chưa tới mức tối đa → hẹn thử lại; đã là lần cuối → thất bại vì hết số lần thử."""
        with self._open(tenant_code) as connection:
            store.hold_claim(connection, job)
            if job.attempt < MAX_ATTEMPTS:
                store.schedule_retry(connection, job, progress.stage, RETRY_DELAYS[job.attempt - 1], detail)
                store.finish_run(connection, progress.run_id, "RETRY", progress.stage, SERVICE_BUSY)
                return
            reason = FailureReason.RETRY_EXHAUSTED
            store.mark_failed(connection, job, reason, progress.stage, detail)
            store.finish_run(connection, progress.run_id, "FAILED", progress.stage, reason)

    def _wait_for_quota(self, tenant_code: str, job: IndexJob, progress: _Progress, error: LlmTemporaryError) -> None:
        """Khoá hết hạn mức ngày của dịch vụ: hẹn thử lại đúng mốc dịch vụ báo và **không** tính lần thử — tệp không
        có lỗi gì, chỉ phải chờ hạn mức mở lại, nên không được thành thất bại vì hết số lần thử."""
        delay = error.quota_wait()
        logger.warning(
            "Khoá mô hình hết hạn mức ngày — tệp %s của doanh nghiệp %s chờ %s rồi xử lý tiếp",
            job.file_id,
            tenant_code,
            delay,
        )
        with self._open(tenant_code) as connection:
            store.hold_claim(connection, job)
            store.schedule_retry(connection, job, progress.stage, delay, str(error), refund_attempt=True)
            store.finish_run(connection, progress.run_id, "RETRY", progress.stage, SERVICE_BUSY)
