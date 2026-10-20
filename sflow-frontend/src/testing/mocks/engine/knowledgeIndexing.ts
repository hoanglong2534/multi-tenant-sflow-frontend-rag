/**
 * Việc đánh chỉ mục tài liệu tri thức chạy nền của "máy chủ mock", TÍNH LẠI LÚC ĐỌC theo mốc thời gian (không có tiến trình
 * chạy thật): mỗi lần thử chờ hàng đợi một giây rồi qua năm giai đoạn, mỗi giai đoạn khoảng 1,5 giây — đọc chữ, chia đoạn,
 * nhúng, ghi chỉ mục, kích hoạt. Tệp PDF không có chữ dừng ở bước đọc chữ; vượt trần số đoạn của gói dừng ở bước chia đoạn;
 * dịch vụ bên ngoài quá tải dừng ở bước nhúng và tự thử lại với giãn cách tăng dần, tối đa 3 lần. Bản tệp mới đang thay chỉ
 * thay bản cũ khi đã kích hoạt xong — trước đó bản cũ vẫn dùng được.
 */
import type { KnowledgeProgress } from '@/features/assistant/types/knowledge';
import { KNOWLEDGE_STAGES, type DocStatus, type KnowledgeStage } from '@/types/enums';

import type { MockKnowledgeDocument, MockKnowledgeFailure, MockKnowledgeRun, MockTenant, TenantDb } from '../model';
import { packageOf } from '../tenantContext';

import { indexedChunkTotal } from './knowledgeCounts';
import { addStorageBytes, currentUsageRow } from './ticketQuota';

/** Thời gian tài liệu nằm trong hàng đợi trước khi bắt đầu, mili giây. */
export const QUEUE_MS = 1_000;
/** Thời gian mỗi giai đoạn, mili giây. */
export const STAGE_MS = 1_500;
/** Số lần thử tối đa khi lỗi tạm. */
export const MAX_ATTEMPTS = 3;
/** Phiên bản chỉ mục hiện hành: mô hình nhúng và số chiều véc-tơ. Tài liệu đánh chỉ mục bằng bản khác cần làm lại. */
export const CURRENT_INDEX_VERSION = 'gemini-embedding-2@768';
/** Giãn cách trước lần thử thứ 2 và thứ 3, mili giây — tăng dần. */
const RETRY_DELAYS_MS = [10_000, 30_000];

/** Chỗ một lần thử sẽ dừng nếu chạy tới đó; `null` = chạy hết năm giai đoạn. */
interface PlannedStop {
  /** Giai đoạn dừng lại. */
  stage: KnowledgeStage;
  /** Lý do dừng (lỗi tạm hay lỗi không chữa được). */
  reason: NonNullable<MockKnowledgeRun['reason']>;
}

/** Bản tệp mà lần thử xử lý. */
function fileOfRun(document: MockKnowledgeDocument, run: MockKnowledgeRun) {
  return run.forReplacement && document.replacement ? document.replacement.file : document.file;
}

/** Số đoạn đang lưu của các tài liệu khác — bản cũ của chính tài liệu này sẽ bị gỡ khi bản mới kích hoạt. */
function chunksOfOtherDocuments(db: TenantDb, document: MockKnowledgeDocument): number {
  const own = document.status === 'INDEXED' ? (document.chunkCount ?? 0) : 0;
  return indexedChunkTotal(db) - own;
}

/** Trần số đoạn của gói; `null` = không giới hạn. */
function chunkLimitOf(tenant: MockTenant): number | null {
  return packageOf(tenant).maxKnowledgeChunks;
}

/** Lần thử sẽ dừng ở đâu và vì sao. */
function plannedStop(db: TenantDb, tenant: MockTenant, document: MockKnowledgeDocument, run: MockKnowledgeRun): PlannedStop | null {
  const file = fileOfRun(document, run);
  if (!file.hasText) return { stage: 'EXTRACT', reason: 'SCANNED' };
  const limit = chunkLimitOf(tenant);
  if (limit !== null && chunksOfOtherDocuments(db, document) + file.plannedChunks > limit) return { stage: 'CHUNK', reason: 'CHUNK_LIMIT' };
  if (!run.forReplacement && run.attempt <= document.transientFailures) return { stage: 'EMBED', reason: 'SERVICE_BUSY' };
  return null;
}

/** Mốc kết thúc giai đoạn thứ `stageIndex` (đếm từ 0) của lần thử, mili giây. */
function stageEndMs(run: MockKnowledgeRun, stageIndex: number): number {
  return Date.parse(run.startedAt) + QUEUE_MS + (stageIndex + 1) * STAGE_MS;
}

/** Ghi trạng thái lên tài liệu hoặc lên bản tệp đang thay. */
function setStatus(document: MockKnowledgeDocument, forReplacement: boolean, status: DocStatus, failure: MockKnowledgeFailure | null): void {
  if (forReplacement && document.replacement) {
    document.replacement.status = status;
    document.replacement.failure = failure;
    return;
  }
  document.status = status;
  document.failure = failure;
}

/** Ghi lại số đoạn đang lưu vào bộ đếm mức dùng tháng hiện tại (siêu dữ liệu vận hành ở Master). */
export function syncChunkUsage(db: TenantDb, tenant: MockTenant): void {
  const usage = currentUsageRow(tenant);
  usage.knowledgeChunkCount = indexedChunkTotal(db);
  usage.updatedAt = new Date().toISOString();
}

/** Bắt đầu lần thử đầu tiên cho tài liệu hoặc bản tệp đang thay; tài liệu chuyển "chờ xử lý". */
export function startIndexing(db: TenantDb, document: MockKnowledgeDocument, forReplacement: boolean, at: number): MockKnowledgeRun {
  db.seq.knowledgeRun += 1;
  const run: MockKnowledgeRun = {
    id: db.seq.knowledgeRun,
    documentId: document.id,
    forReplacement,
    attempt: 1,
    startedAt: new Date(at).toISOString(),
    endedAt: null,
    stoppedStage: null,
    result: 'RUNNING',
    reason: null,
  };
  db.knowledgeRuns.push(run);
  setStatus(document, forReplacement, 'UPLOADED', null);
  return run;
}

/** Tham số câu báo khi tài liệu vượt trần số đoạn. */
function chunkLimitParams(db: TenantDb, tenant: MockTenant, document: MockKnowledgeDocument, run: MockKnowledgeRun) {
  return {
    hienTai: chunksOfOtherDocuments(db, document),
    tran: chunkLimitOf(tenant) ?? 0,
    tenGoi: packageOf(tenant).packageName,
    tenTaiLieu: document.docName,
    soDoan: fileOfRun(document, run).plannedChunks,
  };
}

/** Kích hoạt xong: bản tệp của lần thử thành bản đang dùng. */
function activate(db: TenantDb, tenant: MockTenant, document: MockKnowledgeDocument, run: MockKnowledgeRun, endedAt: string): void {
  if (run.forReplacement && document.replacement) {
    const oldFile = document.file;
    document.file = document.replacement.file;
    document.replacement = null;
    // Bản cũ bị gỡ: đoạn thật của thế hệ cũ, dung lượng tệp cũ
    db.knowledgeChunks = db.knowledgeChunks.filter((chunk) => !(chunk.documentId === document.id && chunk.generation === oldFile.generation));
    addStorageBytes(tenant, -oldFile.fileSize);
  }
  document.status = 'INDEXED';
  document.failure = null;
  document.chunkCount = document.file.plannedChunks;
  document.flaggedChunkCount = document.file.plannedFlagged;
  document.indexedAt = endedAt;
  document.indexVersion = CURRENT_INDEX_VERSION;
  document.updatedAt = endedAt;
}

/** Kết thúc một lần thử đã tới mốc dừng hoặc chạy hết; lỗi tạm thì xếp lần thử kế tiếp. */
function finishRun(db: TenantDb, tenant: MockTenant, document: MockKnowledgeDocument, run: MockKnowledgeRun, stop: PlannedStop | null, endMs: number): void {
  const endedAt = new Date(endMs).toISOString();
  run.endedAt = endedAt;
  if (stop === null) {
    run.result = 'SUCCESS';
    activate(db, tenant, document, run, endedAt);
    syncChunkUsage(db, tenant);
    return;
  }
  run.stoppedStage = stop.stage;
  run.reason = stop.reason;
  if (stop.reason === 'SERVICE_BUSY' && run.attempt < MAX_ATTEMPTS) {
    run.result = 'RETRY';
    db.seq.knowledgeRun += 1;
    const delayMs = RETRY_DELAYS_MS[run.attempt - 1] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1] ?? 0;
    db.knowledgeRuns.push({ ...run, id: db.seq.knowledgeRun, attempt: run.attempt + 1, startedAt: new Date(endMs + delayMs).toISOString(), endedAt: null, stoppedStage: null, result: 'RUNNING', reason: null });
    setStatus(document, run.forReplacement, 'PROCESSING', null);
    return;
  }
  run.result = 'FAILED';
  let failure: MockKnowledgeFailure;
  if (stop.reason === 'SCANNED') failure = { reason: 'SCANNED', params: { tenTep: fileOfRun(document, run).fileName } };
  else if (stop.reason === 'CHUNK_LIMIT') failure = { reason: 'CHUNK_LIMIT', params: chunkLimitParams(db, tenant, document, run) };
  else failure = { reason: 'RETRY_EXHAUSTED', params: { tenTaiLieu: document.docName } };
  setStatus(document, run.forReplacement, 'FAILED', failure);
}

/** Trạng thái của lần thử đang chạy lúc `now`: còn trong hàng đợi (hoặc chờ thử lại) hay đang chạy một giai đoạn. */
function liveStatus(run: MockKnowledgeRun, now: number): DocStatus {
  const isQueued = now < Date.parse(run.startedAt) + QUEUE_MS;
  return isQueued && run.attempt === 1 ? 'UPLOADED' : 'PROCESSING';
}

/**
 * Đưa mọi lần thử đang chạy của doanh nghiệp tới thời điểm `now`: kết thúc lần thử đã qua mốc dừng, xếp lần thử lại, cập
 * nhật trạng thái tài liệu. Lặp tới khi không còn gì đổi, vì một lần thử lại có thể cũng đã qua mốc dừng.
 * @returns `true` khi có thay đổi cần lưu.
 */
export function advanceKnowledge(db: TenantDb, tenant: MockTenant, now = Date.now()): boolean {
  let changedAny = false;
  for (let guard = 0; guard <= MAX_ATTEMPTS * db.knowledgeDocuments.length + 1; guard += 1) {
    let changed = false;
    const running = db.knowledgeRuns.filter((run) => run.result === 'RUNNING').sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    for (const run of running) {
      const document = db.knowledgeDocuments.find((candidate) => candidate.id === run.documentId);
      if (!document) continue;
      const stop = plannedStop(db, tenant, document, run);
      const lastStageIndex = stop ? KNOWLEDGE_STAGES.indexOf(stop.stage) : KNOWLEDGE_STAGES.length - 1;
      const endMs = stageEndMs(run, lastStageIndex);
      if (now < endMs) {
        setStatus(document, run.forReplacement, liveStatus(run, now), null);
        continue;
      }
      finishRun(db, tenant, document, run, stop, endMs);
      changed = true;
    }
    changedAny ||= changed;
    if (!changed) break;
  }
  return changedAny;
}

/** Lần thử mới nhất của tài liệu hoặc của bản tệp đang thay. */
function latestRun(db: TenantDb, documentId: number, forReplacement: boolean): MockKnowledgeRun | undefined {
  return db.knowledgeRuns.filter((run) => run.documentId === documentId && run.forReplacement === forReplacement).sort((a, b) => b.id - a.id)[0];
}

/** Tiến trình lúc `now` của tài liệu (hoặc bản tệp đang thay): giai đoạn, lần thử, mốc thử lại. */
export function progressOf(db: TenantDb, document: MockKnowledgeDocument, forReplacement: boolean, now: number): KnowledgeProgress {
  const run = latestRun(db, document.id, forReplacement);
  const empty: KnowledgeProgress = { stage: null, attempt: 0, maxAttempts: MAX_ATTEMPTS, nextRetryAt: null };
  if (!run) return empty;
  if (run.result !== 'RUNNING') return { ...empty, attempt: run.attempt, stage: run.result === 'SUCCESS' ? null : run.stoppedStage };

  const startMs = Date.parse(run.startedAt);
  if (now < startMs) {
    // Đang chờ thử lại: giai đoạn là chỗ lần trước dừng
    const previous = db.knowledgeRuns.filter((candidate) => candidate.documentId === document.id && candidate.forReplacement === forReplacement && candidate.id < run.id).sort((a, b) => b.id - a.id)[0];
    return { ...empty, attempt: run.attempt, stage: previous?.stoppedStage ?? null, nextRetryAt: run.startedAt };
  }
  const elapsedInStages = now - startMs - QUEUE_MS;
  if (elapsedInStages < 0) return { ...empty, attempt: run.attempt };
  const stageIndex = Math.min(KNOWLEDGE_STAGES.length - 1, Math.floor(elapsedInStages / STAGE_MS));
  return { ...empty, attempt: run.attempt, stage: KNOWLEDGE_STAGES[stageIndex] ?? null };
}
