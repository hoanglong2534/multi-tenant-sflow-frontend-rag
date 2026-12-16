/**
 * Bộ điều hợp MOCK của kho tri thức — cùng hành vi máy chủ thật: chỉ chạy khi gói bật trợ lý ảo và người gọi có quyền quản
 * lý kho; kiểm tệp theo nội dung thật (loại, dung lượng, số trang); chặn tải khi hết dung lượng gói hoặc kho đã chạm trần số
 * đoạn; tải lên và thay tệp trả ngay rồi đánh chỉ mục chạy nền (tính lại lúc đọc ở knowledgeIndexing.ts); không sửa, thay
 * tệp hay xoá khi tài liệu đang xử lý; xoá gỡ mọi đoạn và trả lại dung lượng. Tệp chữ thuần được đọc và chia đoạn thật.
 */
import type { KnowledgeApi } from '@/features/assistant/api/knowledgeApi';
import type {
  KnowledgeDetail,
  KnowledgeInfoInput,
  KnowledgeQuery,
  KnowledgeReplacement,
  KnowledgeRow,
  KnowledgeRun,
  KnowledgeScope,
  KnowledgeScopeInput,
  KnowledgeSummary,
  UploadProgressHandler,
} from '@/features/assistant/types/knowledge';
import type { DownloadedFile } from '@/lib/api/download';
import type { EndpointCode } from '@/lib/api/envelope';
import {
  DOC_DESCRIPTION_MAX,
  DOC_NAME_MAX,
  DOC_NAME_MIN,
  KNOWLEDGE_EXTENSIONS,
  KNOWLEDGE_MAX_FILE_BYTES,
  inspectKnowledgeFile,
  type KnowledgeFileInspection,
} from '@/lib/knowledge/fileRules';
import { DOC_SCOPE_TYPES, DOC_STATUSES, type KnowledgeFileType } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';

import { saveDb } from './db';
import { chunksOfDocument } from './engine/knowledgeChunks';
import { indexedChunkTotal } from './engine/knowledgeCounts';
import { advanceKnowledge, CURRENT_INDEX_VERSION, progressOf, startIndexing, syncChunkUsage } from './engine/knowledgeIndexing';
import { chunkText, type TextChunk } from './engine/knowledgeText';
import { addStorageBytes, assertStorageLeft, currentUsageRow, storageOf } from './engine/ticketQuota';
import { readFile, removeFile, storeFile } from './fileStore';
import { requireModule, requirePermission } from './guard';
import type { MockKnowledgeDocument, MockKnowledgeFile, MockKnowledgeRun, MockTenant, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { placeholderPdf } from './placeholderFile';
import { matchesQuery, paginate } from './query';
import { packageOf, tenantSession } from './tenantContext';

const MB = 1024 * 1024;
/** Mỗi đoạn tương ứng khoảng bấy nhiêu byte tệp — để ước số đoạn của tệp mock không đọc được nội dung (PDF, DOCX, XLSX). */
const BYTES_PER_CHUNK = 17_000;
/** Cỡ trang mặc định của danh sách đoạn. */
const CHUNK_PAGE_SIZE = 50;
/** Các mốc phần trăm giả lập tiến trình tải lên, và khoảng chờ giữa hai mốc (mili giây). */
const UPLOAD_PROGRESS_STEPS = [20, 45, 70, 90, 100];
const UPLOAD_STEP_MS = 80;
/** Thứ tự trạng thái khi sắp theo trạng thái. */
const STATUS_ORDER = Object.fromEntries(DOC_STATUSES.map((status, index) => [status, index]));
/** Tên trạng thái tiếng Việt để điền vào câu "đang ở trạng thái … nên không thực hiện được". */
const STATUS_LABELS = { UPLOADED: 'Chờ xử lý', PROCESSING: 'Đang xử lý', INDEXED: 'Dùng được', FAILED: 'Lỗi' } as const;

/**
 * Kiểm phiên, mô-đun trợ lý ảo, quyền quản lý kho; rồi đưa việc đánh chỉ mục chạy nền tới thời điểm hiện tại.
 * @returns vùng dữ liệu, doanh nghiệp và người gọi.
 */
function session(endpoint: EndpointCode) {
  const context = tenantSession(endpoint);
  requireModule(endpoint, context.tenant, 'ai');
  requirePermission(endpoint, context.db, context.user, 'KNOWLEDGE_MANAGE');
  if (advanceKnowledge(context.db, context.tenant)) saveDb();
  return context;
}

/** Chờ một khoảng ngắn. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Giả lập tiến trình tải tệp lên máy chủ. */
async function simulateUploadProgress(onProgress: UploadProgressHandler | undefined): Promise<void> {
  for (const percent of UPLOAD_PROGRESS_STEPS) {
    await wait(UPLOAD_STEP_MS);
    onProgress?.(percent);
  }
}

// ─── Dựng dữ liệu trả về ───

/** Phạm vi được đọc của tài liệu kèm tên đơn vị, vai trò. */
function toScope(db: TenantDb, document: MockKnowledgeDocument): KnowledgeScope {
  const department = db.departments.find((candidate) => candidate.id === document.scopeDeptId);
  const role = db.roles.find((candidate) => candidate.id === document.scopeRoleId);
  return {
    scopeType: document.scopeType,
    department: document.scopeType === 'DEPARTMENT' && department ? { id: department.id, name: department.name } : null,
    role: document.scopeType === 'ROLE' && role ? { id: role.id, name: role.name } : null,
  };
}

/** Bản tệp đang thay của tài liệu. */
function toReplacement(db: TenantDb, document: MockKnowledgeDocument, now: number): KnowledgeReplacement | null {
  const replacement = document.replacement;
  if (!replacement) return null;
  return {
    fileName: replacement.file.fileName,
    fileType: replacement.file.fileType,
    fileSize: replacement.file.fileSize,
    status: replacement.status,
    progress: progressOf(db, document, true, now),
    failure: replacement.failure,
    createdAt: replacement.createdAt,
  };
}

/** Một dòng bảng kho tri thức lúc `now`. */
function toRow(db: TenantDb, document: MockKnowledgeDocument, now: number): KnowledgeRow {
  const uploader = db.users.find((user) => user.id === document.uploadedBy);
  return {
    id: document.id,
    docName: document.docName,
    description: document.description,
    fileName: document.file.fileName,
    fileType: document.file.fileType,
    fileSize: document.file.fileSize,
    scope: toScope(db, document),
    status: document.status,
    progress: progressOf(db, document, false, now),
    chunkCount: document.chunkCount,
    flaggedChunkCount: document.flaggedChunkCount,
    failure: document.failure,
    uploadedBy: { id: document.uploadedBy, name: uploader?.fullName ?? '' },
    createdAt: document.createdAt,
    indexedAt: document.indexedAt,
    replacement: toReplacement(db, document, now),
  };
}

/** Một dòng lịch sử xử lý; lần thử có mốc bắt đầu ở tương lai là đang chờ. */
function toRun(run: MockKnowledgeRun, now: number): KnowledgeRun {
  const isWaiting = run.result === 'RUNNING' && Date.parse(run.startedAt) > now;
  return {
    attempt: run.attempt,
    forReplacement: run.forReplacement,
    startedAt: run.startedAt,
    endedAt: run.endedAt,
    stoppedStage: run.stoppedStage,
    result: isWaiting ? 'WAITING' : run.result,
    reason: run.reason,
  };
}

/** Chi tiết tài liệu lúc `now`, kèm lịch sử các lần thử mới nhất trước. */
function toDetail(db: TenantDb, document: MockKnowledgeDocument, now: number): KnowledgeDetail {
  const runs = db.knowledgeRuns
    .filter((run) => run.documentId === document.id)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id - a.id)
    .map((run) => toRun(run, now));
  return {
    ...toRow(db, document, now),
    pageCount: document.file.pageCount,
    indexVersion: document.indexVersion,
    currentIndexVersion: CURRENT_INDEX_VERSION,
    runs,
  };
}

/** Số liệu đầu trang kho tri thức — không theo bộ lọc. */
function toSummary(db: TenantDb, tenant: MockTenant): KnowledgeSummary {
  const pkg = packageOf(tenant);
  const usage = currentUsageRow(tenant);
  const storage = storageOf(tenant);
  const count = (statuses: readonly string[]) => db.knowledgeDocuments.filter((document) => statuses.includes(document.status)).length;
  return {
    total: db.knowledgeDocuments.length,
    indexed: count(['INDEXED']),
    processing: count(['UPLOADED', 'PROCESSING']),
    failed: count(['FAILED']),
    packageName: pkg.packageName,
    chunkUsed: indexedChunkTotal(db),
    chunkLimit: pkg.maxKnowledgeChunks,
    aiCallUsed: usage.aiCallCount,
    aiCallLimit: pkg.maxAiCallsPerMonth,
    usesOwnKey: db.settings.llmApiKey !== null,
    storageUsedMb: storage.usedMb,
    storageLimitMb: storage.limitMb,
  };
}

// ─── Kiểm dữ liệu gửi lên ───

/** Báo lỗi một ô của biểu mẫu. */
function failField(endpoint: EndpointCode, key: string): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
}

/** Kiểm tên, mô tả; trả bản đã làm sạch. */
function cleanInfo(endpoint: EndpointCode, input: KnowledgeInfoInput): KnowledgeInfoInput {
  const docName = input.docName.trim();
  if (docName.length < DOC_NAME_MIN || docName.length > DOC_NAME_MAX) failField(endpoint, 'docName');
  const description = input.description?.trim() ?? '';
  if (description.length > DOC_DESCRIPTION_MAX) failField(endpoint, 'description');
  return { docName, description: description || null };
}

/** Kiểm phạm vi: loại hợp lệ; đơn vị, vai trò phải có thật khi phạm vi cần. Trả bản chỉ giữ trường đúng loại. */
function cleanScope(endpoint: EndpointCode, db: TenantDb, scope: KnowledgeScopeInput): KnowledgeScopeInput {
  if (!(DOC_SCOPE_TYPES as readonly string[]).includes(scope.scopeType)) failField(endpoint, 'scopeType');
  if (scope.scopeType === 'DEPARTMENT') {
    if (!db.departments.some((department) => department.id === scope.scopeDeptId)) failField(endpoint, 'scopeDeptId');
    return { scopeType: 'DEPARTMENT', scopeDeptId: scope.scopeDeptId, scopeRoleId: null };
  }
  if (scope.scopeType === 'ROLE') {
    if (!db.roles.some((role) => role.id === scope.scopeRoleId)) failField(endpoint, 'scopeRoleId');
    return { scopeType: 'ROLE', scopeDeptId: null, scopeRoleId: scope.scopeRoleId };
  }
  return { scopeType: 'ALL', scopeDeptId: null, scopeRoleId: null };
}

/** Kiểm tệp theo nội dung thật; sai loại, quá dung lượng, rỗng → 400 tệp không hợp lệ; PDF quá số trang → 400 vượt giới hạn. */
async function inspectUpload(endpoint: EndpointCode, file: File): Promise<KnowledgeFileInspection & { fileType: KnowledgeFileType }> {
  const inspection = await inspectKnowledgeFile(file, file.name);
  if (inspection.issue === 'PAGES') {
    fail(endpoint, 400, 'MSG-120', { params: { tenTep: file.name, soTrangHoacSoDong: `${inspection.pageCount ?? 0} trang` } });
  }
  if (inspection.issue !== null || inspection.fileType === null) {
    fail(endpoint, 400, 'MSG-84', {
      params: {
        danhSachDuoi: KNOWLEDGE_EXTENSIONS.map((extension) => extension.slice(1).toUpperCase()).join(', '),
        n: KNOWLEDGE_MAX_FILE_BYTES / MB,
        duoiThat: inspection.actualExtension,
        kichThuocThat: (file.size / MB).toFixed(1),
      },
    });
  }
  return { ...inspection, fileType: inspection.fileType };
}

/** Chặn bằng 429 khi kho đã chạm trần số đoạn của gói — tài liệu đã có vẫn dùng bình thường. */
function assertChunkRoom(endpoint: EndpointCode, db: TenantDb, tenant: MockTenant, docName: string): void {
  const pkg = packageOf(tenant);
  const used = indexedChunkTotal(db);
  if (pkg.maxKnowledgeChunks !== null && used >= pkg.maxKnowledgeChunks) {
    fail(endpoint, 429, 'MSG-121', { params: { hienTai: used, tran: pkg.maxKnowledgeChunks, tenGoi: pkg.packageName, tenTaiLieu: docName, soDoan: 0 } });
  }
}

/** Tìm tài liệu trong kho của doanh nghiệp; không có → 404 (cùng câu cho tài liệu của doanh nghiệp khác). */
function findDocument(endpoint: EndpointCode, db: TenantDb, id: number): MockKnowledgeDocument {
  const document = db.knowledgeDocuments.find((candidate) => candidate.id === id);
  if (!document) fail(endpoint, 404, 'MSG-32');
  return document;
}

/**
 * Chặn bằng 409 khi tài liệu hoặc bản tệp đang thay còn đang xử lý. Mọi phần còn dở chỉ đang chờ giờ tự thử lại thì báo
 * kèm giờ đó, giống máy chủ.
 */
function assertNotBusy(endpoint: EndpointCode, db: TenantDb, document: MockKnowledgeDocument): void {
  const busyStatuses = ['UPLOADED', 'PROCESSING'];
  const now = Date.now();
  const retryTimes: (string | null)[] = [];
  if (busyStatuses.includes(document.status)) retryTimes.push(progressOf(db, document, false, now).nextRetryAt);
  if (document.replacement !== null && busyStatuses.includes(document.replacement.status)) {
    retryTimes.push(progressOf(db, document, true, now).nextRetryAt);
  }
  if (retryTimes.length === 0) return;
  const waitingTimes = retryTimes.filter((time): time is string => time !== null).sort();
  if (waitingTimes.length === retryTimes.length) {
    fail(endpoint, 409, 'MSG-138', { params: { tenTaiLieu: document.docName, gioThuLai: formatDateTime(waitingTimes[0]) } });
  }
  fail(endpoint, 409, 'MSG-136', { params: { tenTaiLieu: document.docName } });
}

/**
 * Chặn xoá bằng 409 khi tài liệu hoặc bản tệp đang thay đang xử lý hay sắp tới lượt; phần chỉ đang chờ giờ tự thử lại
 * thì vẫn xoá được, giống máy chủ.
 */
function assertDeletable(endpoint: EndpointCode, db: TenantDb, document: MockKnowledgeDocument): void {
  const busyStatuses = ['UPLOADED', 'PROCESSING'];
  const now = Date.now();
  const documentRunning = busyStatuses.includes(document.status) && progressOf(db, document, false, now).nextRetryAt === null;
  const replacementRunning =
    document.replacement !== null &&
    busyStatuses.includes(document.replacement.status) &&
    progressOf(db, document, true, now).nextRetryAt === null;
  if (documentRunning || replacementRunning) {
    fail(endpoint, 409, 'MSG-136', { params: { tenTaiLieu: document.docName } });
  }
}

// ─── Tệp ───

/** Khoá lưu nội dung tệp: theo doanh nghiệp, tài liệu, thế hệ tệp. */
function fileKeyOf(tenantCode: string, documentId: number, generation: number): string {
  return `${tenantCode}/knowledge/${documentId}/${generation}`;
}

/** Tệp đã đọc xong: thông tin bản tệp và các đoạn thật (chỉ tệp chữ thuần). */
interface PreparedFile {
  /** Thông tin bản tệp (tên, loại, dung lượng, số trang). */
  file: Omit<MockKnowledgeFile, 'fileKey' | 'generation'>;
  /** Các đoạn đã chia của tệp chữ thuần; rỗng với loại tệp khác. */
  chunks: TextChunk[];
}

/** Đọc tệp để biết số đoạn: tệp chữ thuần chia đoạn thật; loại khác ước theo dung lượng. */
async function prepareFile(file: File, inspection: KnowledgeFileInspection & { fileType: KnowledgeFileType }): Promise<PreparedFile> {
  const base = { fileName: file.name, fileType: inspection.fileType, fileSize: file.size, pageCount: inspection.pageCount, hasText: inspection.hasText };
  if (inspection.fileType === 'TXT') {
    const chunks = chunkText(await file.text());
    const flagged = chunks.filter((chunk) => chunk.flagged).length;
    return { file: { ...base, plannedChunks: chunks.length, plannedFlagged: flagged, synthetic: false }, chunks };
  }
  const estimated = Math.max(1, Math.ceil(file.size / BYTES_PER_CHUNK));
  return { file: { ...base, plannedChunks: estimated, plannedFlagged: 0, synthetic: true }, chunks: [] };
}

/** Lưu các đoạn thật của một thế hệ tệp. */
function storeChunks(db: TenantDb, documentId: number, generation: number, chunks: TextChunk[]): void {
  chunks.forEach((chunk, index) => {
    db.knowledgeChunks.push({ documentId, generation, seq: index + 1, position: chunk.position, content: chunk.content, flagged: chunk.flagged });
  });
}

/** Gỡ một bản tệp khỏi kho: nội dung tệp, đoạn thật, dung lượng. */
function discardFile(db: TenantDb, tenant: MockTenant, documentId: number, file: MockKnowledgeFile): void {
  db.knowledgeChunks = db.knowledgeChunks.filter((chunk) => !(chunk.documentId === documentId && chunk.generation === file.generation));
  addStorageBytes(tenant, -file.fileSize);
  // Xoá nội dung ở kho trình duyệt chạy sau — không cần chờ, lỗi thì tệp mồ côi chỉ chiếm chỗ trong trình duyệt
  if (file.fileKey) void removeFile(file.fileKey);
}

/** Nội dung tải về: tệp thật đã lưu; tệp chữ thuần mẫu ghép lại từ đoạn; còn lại là tệp PDF mẫu. */
export async function downloadContent(db: TenantDb, document: MockKnowledgeDocument): Promise<DownloadedFile> {
  const file = document.file;
  const stored = file.fileKey ? await readFile(file.fileKey) : null;
  if (stored) return { blob: stored, filename: file.fileName };
  if (!file.synthetic) {
    const text = chunksOfDocument(db, document)
      .map((chunk) => chunk.content)
      .join('\n\n');
    return { blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), filename: file.fileName };
  }
  const pdfName = file.fileName.replace(/\.[^.]+$/, '.pdf');
  return { blob: placeholderPdf(pdfName), filename: pdfName };
}

// ─── Lọc bảng ───

/** `true` khi tài liệu khớp mọi bộ lọc của bảng. */
function matchesFilters(db: TenantDb, document: MockKnowledgeDocument, query: KnowledgeQuery, now: number): boolean {
  if (!matchesQuery(query.q, document.docName, document.description)) return false;
  if (query.status?.length && !query.status.includes(document.status)) return false;
  if (query.scopeType?.length && !query.scopeType.includes(document.scopeType)) return false;
  if (query.fileType?.length && !query.fileType.includes(document.file.fileType)) return false;
  if (query.flaggedOnly && document.flaggedChunkCount === 0) return false;
  if (query.stage?.length) {
    const stage = progressOf(db, document, false, now).stage;
    const isRunning = document.status === 'UPLOADED' || document.status === 'PROCESSING';
    if (!isRunning || stage === null || !query.stage.includes(stage)) return false;
  }
  return true;
}

/** Bộ điều hợp mock của cổng kho tri thức. */
export const knowledgeMockApi: KnowledgeApi = {
  async listDocuments(query) {
    await delay();
    const { db, tenant } = session('EP-11-01');
    const now = Date.now();
    const documents = db.knowledgeDocuments.filter((document) => matchesFilters(db, document, query, now));
    const page = paginate(
      'EP-11-01',
      documents,
      query,
      {
        createdAt: (document) => document.createdAt,
        docName: (document) => document.docName.toLocaleLowerCase('vi'),
        status: (document) => STATUS_ORDER[document.status] ?? 0,
        chunkCount: (document) => document.chunkCount,
      },
      'createdAt,desc',
    );
    return { items: page.items.map((document) => toRow(db, document, now)), meta: page.meta, summary: toSummary(db, tenant) };
  },

  async getDocument(id) {
    await delay();
    const { db } = session('EP-11-03');
    return toDetail(db, findDocument('EP-11-03', db, id), Date.now());
  },

  async uploadDocument(file, meta, onProgress) {
    await delay();
    const checked = session('EP-11-02');
    const info = cleanInfo('EP-11-02', meta);
    const scope = cleanScope('EP-11-02', checked.db, meta);
    const inspection = await inspectUpload('EP-11-02', file);
    assertStorageLeft('EP-11-02', checked.tenant, file.size);
    assertChunkRoom('EP-11-02', checked.db, checked.tenant, info.docName);
    await simulateUploadProgress(onProgress);
    const prepared = await prepareFile(file, inspection);

    // Đọc lại phiên sau các bước chờ để ghi vào bản dữ liệu mới nhất
    const { db, tenant, user } = session('EP-11-02');
    db.seq.knowledgeDocument += 1;
    const id = db.seq.knowledgeDocument;
    const fileKey = fileKeyOf(tenant.code, id, 1);
    await storeFile(fileKey, file);
    const now = new Date().toISOString();
    const document: MockKnowledgeDocument = {
      id,
      ...info,
      file: { ...prepared.file, fileKey, generation: 1 },
      ...scope,
      status: 'UPLOADED',
      chunkCount: null,
      flaggedChunkCount: 0,
      indexedAt: null,
      failure: null,
      indexVersion: null,
      transientFailures: 0,
      uploadedBy: user.id,
      createdAt: now,
      updatedAt: now,
      replacement: null,
    };
    db.knowledgeDocuments.push(document);
    storeChunks(db, id, 1, prepared.chunks);
    startIndexing(db, document, false, Date.now());
    addStorageBytes(tenant, file.size);
    saveDb();
    return toRow(db, document, Date.now());
  },

  async updateDocument(id, input) {
    await delay();
    const { db } = session('EP-11-04');
    const document = findDocument('EP-11-04', db, id);
    assertNotBusy('EP-11-04', db, document);
    const info = cleanInfo('EP-11-04', input);
    document.docName = info.docName;
    document.description = info.description;
    document.updatedAt = new Date().toISOString();
    saveDb();
    return toDetail(db, document, Date.now());
  },

  async updateScope(id, input) {
    await delay();
    const { db } = session('EP-11-05');
    const document = findDocument('EP-11-05', db, id);
    assertNotBusy('EP-11-05', db, document);
    const scope = cleanScope('EP-11-05', db, input);
    document.scopeType = scope.scopeType;
    document.scopeDeptId = scope.scopeDeptId;
    document.scopeRoleId = scope.scopeRoleId;
    document.updatedAt = new Date().toISOString();
    saveDb();
    return toDetail(db, document, Date.now());
  },

  async replaceFile(id, file, onProgress) {
    await delay();
    const checked = session('EP-11-06');
    assertNotBusy('EP-11-06', checked.db, findDocument('EP-11-06', checked.db, id));
    const inspection = await inspectUpload('EP-11-06', file);
    assertStorageLeft('EP-11-06', checked.tenant, file.size);
    await simulateUploadProgress(onProgress);
    const prepared = await prepareFile(file, inspection);

    const { db, tenant } = session('EP-11-06');
    const document = findDocument('EP-11-06', db, id);
    // Bản thay trước đó đã lỗi thì bỏ hẳn, thay bằng bản mới này
    if (document.replacement) {
      discardFile(db, tenant, id, document.replacement.file);
      document.replacement = null;
    }
    const generation = document.file.generation + 1;
    const fileKey = fileKeyOf(tenant.code, id, generation);
    await storeFile(fileKey, file);
    const newFile: MockKnowledgeFile = { ...prepared.file, fileKey, generation };
    storeChunks(db, id, generation, prepared.chunks);
    addStorageBytes(tenant, file.size);
    const now = new Date().toISOString();
    if (document.status === 'INDEXED') {
      // Bản cũ vẫn phục vụ câu trả lời tới khi bản mới kích hoạt
      document.replacement = { file: newFile, status: 'UPLOADED', failure: null, createdAt: now };
      startIndexing(db, document, true, Date.now());
    } else {
      // Tài liệu lỗi không có bản nào đang dùng — thay thẳng và chạy lại từ đầu
      discardFile(db, tenant, id, document.file);
      document.file = newFile;
      document.chunkCount = null;
      document.flaggedChunkCount = 0;
      document.transientFailures = 0;
      startIndexing(db, document, false, Date.now());
    }
    document.updatedAt = now;
    saveDb();
    return toDetail(db, document, Date.now());
  },

  async reindexDocument(id) {
    await delay();
    const { db } = session('EP-11-07');
    const document = findDocument('EP-11-07', db, id);
    assertNotBusy('EP-11-07', db, document);
    if (document.status !== 'FAILED') {
      fail('EP-11-07', 409, 'MSG-34', { params: { doiTuong: 'Tài liệu', ten: document.docName, trangThai: STATUS_LABELS[document.status] } });
    }
    // Đặt lại số lần thử; giả lập dịch vụ bên ngoài đã hồi lại nên lần chạy lại không còn lỗi tạm
    document.transientFailures = 0;
    document.failure = null;
    document.updatedAt = new Date().toISOString();
    startIndexing(db, document, false, Date.now());
    saveDb();
    return toDetail(db, document, Date.now());
  },

  async downloadDocument(id) {
    await delay();
    const { db } = session('EP-11-08');
    return downloadContent(db, findDocument('EP-11-08', db, id));
  },

  async deleteDocument(id) {
    await delay();
    const { db, tenant } = session('EP-11-09');
    const document = findDocument('EP-11-09', db, id);
    assertDeletable('EP-11-09', db, document);
    discardFile(db, tenant, id, document.file);
    if (document.replacement) discardFile(db, tenant, id, document.replacement.file);
    db.knowledgeDocuments = db.knowledgeDocuments.filter((candidate) => candidate.id !== id);
    db.knowledgeRuns = db.knowledgeRuns.filter((run) => run.documentId !== id);
    syncChunkUsage(db, tenant);
    saveDb();
  },

  async listChunks(id, query) {
    await delay();
    const { db } = session('EP-11-22');
    const document = findDocument('EP-11-22', db, id);
    // Đoạn chỉ có khi tài liệu đã dùng được; trong lúc thay tệp vẫn là đoạn của bản đang dùng
    const chunks = document.status === 'INDEXED' ? chunksOfDocument(db, document) : [];
    const filtered = chunks.filter((chunk) => (!query.flaggedOnly || chunk.flagged) && matchesQuery(query.q, chunk.content, chunk.position));
    return paginate('EP-11-22', filtered, { ...query, size: query.size ?? CHUNK_PAGE_SIZE }, {}, null);
  },
};
