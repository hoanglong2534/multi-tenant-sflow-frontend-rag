/**
 * Nghiệp vụ VẬN HÀNH của mock nền tảng, dùng chung cho mock giám sát, nâng cấp, sao lưu, cảnh báo nền tảng và seed:
 * nâng cấp cấu trúc chạy tuần tự giả lập (lỗi không lan), sao lưu thành tệp văn bản đọc lại được, giữ 7 bản, phục hồi.
 * Mọi hàm nhận mốc thời gian `now` từ ngoài để seed rải được dữ liệu theo thời gian.
 */
import { recordPlatformAudit } from './audit';
import type { MasterDb, MockBackup, MockSchemaUpgrade, MockTenant, MockUpgradeFailure, TenantDb } from './model';
import { LATEST_SCHEMA_VERSION } from './seed/master';

/** Số bản sao lưu thành công được giữ tệp cho mỗi doanh nghiệp; bản cũ hơn bị dọn. */
export const BACKUP_KEEP_COUNT = 7;

/** Tên kịch bản migration theo phiên bản đích của từng bước (nhánh `db/migration/tenant/`). */
const MIGRATION_SCRIPTS: Record<string, string> = {
  '2': 'V2__seed_catalog.sql',
  '3': 'V3__add_ticket_index.sql',
  '4': 'V4__add_sla_hours.sql',
};

/** Thời gian chạy giả lập tối thiểu của một tenant, mili giây. */
const UPGRADE_MIN_MS = 1_000;
/** Biên độ cộng thêm để mỗi tenant chạy lâu khác nhau (1 → 2,5 giây). */
const UPGRADE_SPREAD_MS = 1_500;
/** Số nguyên tố để rải thời gian chạy theo khoá tenant — chỉ để thời gian trông khác nhau, không có nghĩa nghiệp vụ. */
const UPGRADE_SPREAD_FACTOR = 373;

/** Trạng thái doanh nghiệp được nâng cấp; trạng thái khác thì bỏ qua. */
const UPGRADABLE_STATUSES = ['ACTIVE', 'SUSPENDED', 'EXPIRED'];

/** Chuỗi đánh dấu dòng đầu của tệp bản sao mock. */
const BACKUP_HEADER_PREFIX = '-- SFLOW backup';
/** Đọc dòng đầu: mã tenant, thời điểm sao lưu, phiên bản cấu trúc, loại bản sao. */
const BACKUP_HEADER_PATTERN = /^-- SFLOW backup \| tenant=([a-z0-9-]+) \| backedUpAt=(\S+) \| schema=(\S*) \| type=([A-Z_]+)$/;

// ─── Phiên bản cấu trúc ───────────────────────────────────────────────────────────────────────────

/** So hai phiên bản dạng số (`'3'` < `'4'`); `null` (chưa khởi tạo xong) luôn nhỏ nhất. */
export function compareVersions(left: string | null, right: string | null): number {
  return Number(left ?? 0) - Number(right ?? 0);
}

/** `true` khi tenant đã khởi tạo xong nhưng còn thấp hơn phiên bản mới nhất. */
export function isOutdated(tenant: MockTenant): boolean {
  return tenant.schemaVersion !== null && compareVersions(tenant.schemaVersion, LATEST_SCHEMA_VERSION) < 0;
}

/** Kịch bản đầu tiên sẽ chạy khi nâng từ phiên bản `fromVersion`. */
function firstScriptAfter(fromVersion: string | null): string {
  const nextVersion = String(Number(fromVersion ?? 0) + 1);
  return MIGRATION_SCRIPTS[nextVersion] ?? `V${nextVersion}__migration.sql`;
}

/** Lỗi định sẵn của tenant khi nâng cấp: vùng dữ liệu không kết nối được thì hỏng ngay kịch bản đầu tiên. */
function upgradeFailureOf(tenant: MockTenant): MockUpgradeFailure | null {
  if (!tenant.unreachable) return null;
  const script = firstScriptAfter(tenant.schemaVersion);
  return { script, message: `Hết thời gian chờ (30 giây) khi mở kết nối tới vùng dữ liệu để chạy ${script}` };
}

/** Thời gian chạy giả lập của một tenant — tất định theo khoá tenant để kiểm thử ổn định. */
function upgradeDurationOf(tenant: MockTenant): number {
  return UPGRADE_MIN_MS + ((tenant.id * UPGRADE_SPREAD_FACTOR) % UPGRADE_SPREAD_MS);
}

/** Thông tin để lên lịch một lần chạy nâng cấp. */
export interface UpgradeRunInput {
  /** Mã lần chạy (UUID). */
  runCode: string;
  /** Các tenant theo đúng thứ tự sẽ chạy. */
  tenants: MockTenant[];
  /** System Admin bấm chạy; `null` khi do seed. */
  adminId: number | null;
  /** Mốc bắt đầu tenant đầu tiên, mili giây. */
  startAt: number;
}

/**
 * Lên lịch một lần nâng cấp: mỗi doanh nghiệp một dòng `RUNNING`, mốc bắt đầu nối tiếp nhau — chạy TUẦN TỰ, mỗi doanh
 * nghiệp độc lập. Doanh nghiệp ở trạng thái không nâng cấp được ghi ngay một dòng lỗi, không chặn các doanh nghiệp khác.
 * Ghi một dòng nhật ký `SCHEMA_UPGRADE` cho cả lần chạy.
 */
export function planUpgradeRun(master: MasterDb, input: UpgradeRunInput): void {
  let startAt = input.startAt;
  for (const tenant of input.tenants) {
    master.seq.schemaUpgrade += 1;
    const row: MockSchemaUpgrade = {
      id: master.seq.schemaUpgrade,
      runCode: input.runCode,
      tenantId: tenant.id,
      fromVersion: tenant.schemaVersion,
      targetVersion: LATEST_SCHEMA_VERSION,
      toVersion: null,
      status: 'RUNNING',
      failedScript: null,
      errorMessage: null,
      startedAt: new Date(startAt).toISOString(),
      finishedAt: null,
      durationMs: null,
      triggeredByAdminId: input.adminId,
      plannedEndAt: startAt,
      plannedFailure: null,
    };
    if (UPGRADABLE_STATUSES.includes(tenant.status)) {
      const duration = upgradeDurationOf(tenant);
      row.plannedEndAt = startAt + duration;
      row.plannedFailure = upgradeFailureOf(tenant);
      startAt += duration;
    } else {
      row.plannedFailure = { script: '', message: `Bỏ qua: doanh nghiệp đang ở trạng thái ${tenant.status}` };
    }
    master.schemaUpgrades.push(row);
  }
  const names = input.tenants.map((tenant) => tenant.code).join(', ');
  recordPlatformAudit(master, {
    actorAdminId: input.adminId,
    tenantId: null,
    action: 'SCHEMA_UPGRADE',
    targetType: 'SCHEMA_UPGRADE_RUN',
    targetId: input.runCode,
    detail: `Nâng cấp tới V${LATEST_SCHEMA_VERSION}: ${names}`,
    createdAt: new Date(input.startAt).toISOString(),
  });
}

/** Chốt một dòng nâng cấp đã tới mốc kết thúc: lỗi thì giữ nguyên phiên bản cũ, xong thì cập nhật doanh nghiệp. */
function finishUpgrade(master: MasterDb, row: MockSchemaUpgrade): void {
  const startedAtMs = Date.parse(row.startedAt);
  row.finishedAt = new Date(row.plannedEndAt).toISOString();
  row.durationMs = row.plannedEndAt - startedAtMs;
  if (row.plannedFailure) {
    row.status = 'FAILED';
    row.toVersion = row.fromVersion;
    row.failedScript = row.plannedFailure.script || null;
    row.errorMessage = row.plannedFailure.message;
    return;
  }
  row.status = 'SUCCESS';
  row.toVersion = row.targetVersion;
  const tenant = master.tenants.find((candidate) => candidate.id === row.tenantId);
  if (tenant) tenant.schemaVersion = row.targetVersion;
}

/**
 * "Cho thời gian trôi" tới `now`: mọi dòng `RUNNING` đã quá mốc kết thúc được chốt. Gọi ở đầu mỗi lần đọc tiến trình —
 * mock không có tiến trình chạy nền nên tiến độ được tính lại theo đồng hồ.
 * @returns `true` khi có dòng vừa đổi, để bên gọi biết cần lưu.
 */
export function advanceUpgrades(master: MasterDb, now = Date.now()): boolean {
  let changed = false;
  for (const row of master.schemaUpgrades) {
    if (row.status === 'RUNNING' && row.plannedEndAt <= now) {
      finishUpgrade(master, row);
      changed = true;
    }
  }
  return changed;
}

/** Các dòng nâng cấp đã "xảy ra" tới `now` — dòng còn xếp hàng (bắt đầu ở tương lai) chưa được ghi ở máy chủ thật. */
export function visibleUpgrades(master: MasterDb, now = Date.now()): MockSchemaUpgrade[] {
  const nowIso = new Date(now).toISOString();
  return master.schemaUpgrades.filter((row) => row.startedAt <= nowIso);
}

// ─── Sao lưu và phục hồi ──────────────────────────────────────────────────────────────────────────

/** Tên tệp bản sao, ví dụ `bcphong_20261015T0200Z.sql` (mock là `.sql` văn bản, không nén). */
export function backupFileName(tenantCode: string, backedUpAt: string): string {
  const stamp = backedUpAt.replace(/[-:]/g, '').slice(0, 13);
  return `${tenantCode}_${stamp}Z.sql`;
}

/**
 * Nội dung tệp bản sao mock: dòng đầu máy đọc được (mã tenant, thời điểm, phiên bản, loại), dòng chú thích, rồi bản chụp
 * JSON của vùng dữ liệu. Nhờ vậy tệp tải về tải lên lại được thật ở khối phục hồi.
 */
export function backupFileText(tenantCode: string, backup: Pick<MockBackup, 'startedAt' | 'schemaVersion' | 'backupType'>, snapshot: TenantDb): string {
  const header = `${BACKUP_HEADER_PREFIX} | tenant=${tenantCode} | backedUpAt=${backup.startedAt} | schema=${backup.schemaVersion ?? ''} | type=${backup.backupType}`;
  const note = '-- Bản sao giả lập của chế độ mock: phần dưới là dữ liệu JSON của vùng dữ liệu, không phải pg_dump.';
  return `${header}\n${note}\n${JSON.stringify(snapshot)}\n`;
}

/** Nội dung đọc được từ một tệp bản sao. */
export interface ParsedBackupFile {
  /** Mã tenant ghi trong tệp. */
  tenantCode: string;
  /** Thời điểm sao lưu, chuỗi ISO 8601. */
  backedUpAt: string;
  /** Phiên bản cấu trúc trong tệp; `null` khi trống. */
  schemaVersion: string | null;
  /** Bản chụp vùng dữ liệu. */
  snapshot: TenantDb;
}

/** `true` khi giá trị có đủ các mảng chính của một vùng dữ liệu — chặn tệp JSON lạ. */
function looksLikeTenantDb(value: unknown): value is TenantDb {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<TenantDb>;
  // Tệp sao lưu tải về từ bản dữ liệu mock cũ (chưa có bảng quy trình, lĩnh vực mẫu đơn, đơn, tài liệu tri thức) bị coi là sai định dạng, không phục hồi dở dang
  return (
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.departments) &&
    Array.isArray(candidate.workflows) &&
    Array.isArray(candidate.formCategories) &&
    Array.isArray(candidate.tickets) &&
    Array.isArray(candidate.knowledgeDocuments) &&
    typeof candidate.settings === 'object'
  );
}

/** Đọc tệp bản sao; sai định dạng → `null`. */
export function parseBackupFile(text: string): ParsedBackupFile | null {
  const firstBreak = text.indexOf('\n');
  const headerLine = firstBreak < 0 ? text : text.slice(0, firstBreak);
  const header = BACKUP_HEADER_PATTERN.exec(headerLine.trim());
  if (!header) return null;
  const jsonStart = text.indexOf('{');
  if (jsonStart < 0) return null;
  try {
    const snapshot: unknown = JSON.parse(text.slice(jsonStart));
    if (!looksLikeTenantDb(snapshot)) return null;
    const [, tenantCode = '', backedUpAt = '', schemaVersion = ''] = header;
    return { tenantCode, backedUpAt, schemaVersion: schemaVersion || null, snapshot };
  } catch {
    // Phần JSON hỏng — coi như tệp sai định dạng
    return null;
  }
}

/** Số byte UTF-8 của một chuỗi — kích thước tệp hiện ở trang Sao lưu và phục hồi. */
function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** Thông tin một lần sao lưu. */
export interface BackupInput {
  /** Hằng ngày · bấm tay · trước khi phục hồi. */
  type: MockBackup['backupType'];
  /** System Admin bấm; `null` = bộ định thời. */
  adminId: number | null;
  /** Mốc sao lưu, mili giây. */
  at: number;
}

/** Ghi một bản sao lưu THÀNH CÔNG kèm bản chụp vùng dữ liệu, rồi dọn bản cũ theo chính sách giữ 7 bản. */
export function createBackup(master: MasterDb, tenant: MockTenant, db: TenantDb, input: BackupInput): MockBackup {
  const startedAt = new Date(input.at).toISOString();
  const snapshot = structuredClone(db);
  master.seq.backup += 1;
  const backup: MockBackup = {
    id: master.seq.backup,
    tenantId: tenant.id,
    backupType: input.type,
    status: 'SUCCESS',
    fileName: backupFileName(tenant.code, startedAt),
    fileSizeBytes: null,
    schemaVersion: tenant.schemaVersion,
    errorMessage: null,
    startedAt,
    // Mock sao lưu xong ngay — máy chủ thật mất vài giây với `pg_dump`
    finishedAt: startedAt,
    createdByAdminId: input.adminId,
    snapshot,
  };
  backup.fileSizeBytes = byteLength(backupFileText(tenant.code, backup, snapshot));
  master.backups.push(backup);
  purgeOldBackups(master, tenant.id);
  return backup;
}

/** Ghi một lần sao lưu THẤT BẠI — nguồn cảnh báo `BACKUP_FAILED` của quản trị viên nền tảng. */
export function createFailedBackup(master: MasterDb, tenant: MockTenant, input: BackupInput, errorMessage: string): MockBackup {
  const startedAt = new Date(input.at).toISOString();
  master.seq.backup += 1;
  const backup: MockBackup = {
    id: master.seq.backup,
    tenantId: tenant.id,
    backupType: input.type,
    status: 'FAILED',
    fileName: null,
    fileSizeBytes: null,
    schemaVersion: tenant.schemaVersion,
    errorMessage,
    startedAt,
    finishedAt: startedAt,
    createdByAdminId: input.adminId,
    snapshot: null,
  };
  master.backups.push(backup);
  return backup;
}

/** Giữ tệp của 7 bản thành công mới nhất; bản cũ hơn chuyển `PURGED`, bỏ bản chụp (tải lại thì báo tệp đã dọn). */
function purgeOldBackups(master: MasterDb, tenantId: number): void {
  const kept = master.backups
    .filter((backup) => backup.tenantId === tenantId && backup.status === 'SUCCESS')
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const backup of kept.slice(BACKUP_KEEP_COUNT)) {
    backup.status = 'PURGED';
    backup.snapshot = null;
  }
}

/** Số liệu tóm tắt một vùng dữ liệu cho bảng so sánh ở popup xác nhận phục hồi. */
export interface DataSummary {
  /** Số người dùng. */
  users: number;
  /** Số đơn đã gửi (không tính nháp). */
  tickets: number;
  /** Số tài liệu tri thức. */
  documents: number;
}

/** Đếm người dùng, đơn, tài liệu của một vùng dữ liệu. */
export function summarize(db: TenantDb): DataSummary {
  const submittedTickets = db.tickets.filter((ticket) => ticket.status !== 'DRAFT');
  return { users: db.users.length, tickets: submittedTickets.length, documents: db.knowledgeDocuments.length };
}
