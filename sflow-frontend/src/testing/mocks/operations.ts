/**
 * Nghiệp vụ VẬN HÀNH của mock nền tảng, dùng chung cho mock giám sát, sao lưu, cảnh báo nền tảng và seed:
 * sao lưu thành tệp văn bản đọc lại được, giữ 7 bản, phục hồi.
 * Mọi hàm nhận mốc thời gian `now` từ ngoài để seed rải được dữ liệu theo thời gian.
 */
import type { MasterDb, MockBackup, MockTenant, TenantDb } from './model';

/** Số bản sao lưu thành công được giữ tệp cho mỗi doanh nghiệp; bản cũ hơn bị dọn. */
const BACKUP_KEEP_COUNT = 7;

/** Chuỗi đánh dấu dòng đầu của tệp bản sao mock. */
const BACKUP_HEADER_PREFIX = '-- SFLOW backup';
/** Đọc dòng đầu: mã tenant, thời điểm sao lưu, phiên bản cấu trúc, loại bản sao. */
const BACKUP_HEADER_PATTERN = /^-- SFLOW backup \| tenant=([a-z0-9-]+) \| backedUpAt=(\S+) \| schema=(\S*) \| type=([A-Z_]+)$/;

// ─── Sao lưu và phục hồi ──────────────────────────────────────────────────────────────────────────

/** Tên tệp bản sao, ví dụ `bcphong_20261015T0200Z.sql` (mock là `.sql` văn bản, không nén). */
function backupFileName(tenantCode: string, backedUpAt: string): string {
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
interface ParsedBackupFile {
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
interface BackupInput {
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
interface DataSummary {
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
