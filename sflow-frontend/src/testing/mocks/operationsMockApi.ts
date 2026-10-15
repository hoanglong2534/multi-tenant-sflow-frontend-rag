/**
 * Bộ điều hợp MOCK của cổng vận hành nền tảng — cùng giao diện OperationsApi, cùng hành vi 07 §7.5:
 * giám sát mức sử dụng (EP-03-32, 33), nâng cấp cấu trúc chạy tuần tự, lỗi không lan (EP-03-34 → 36, BR-06),
 * sao lưu và phục hồi (EP-03-37 → 41). Chỉ System Admin còn hoạt động gọi được.
 * Xuất tệp ở mock trả CSV; tệp bản sao là văn bản `.sql` chứa bản chụp JSON (xem operations.ts).
 */
import type { OperationsApi } from '@/features/platform/api/operationsApi';
import type { QuotaKey } from '@/features/platform/types/package';
import type {
  BackupRow,
  SchemaTenantRow,
  SchemaUpgradeRow,
  UsageFilter,
  UsageRow,
  UsageSummary,
} from '@/features/platform/types/operations';
import type { EndpointCode } from '@/lib/api/envelope';
import viPlatform from '@/locales/vi/a_platform.json';

import { recordPlatformAudit } from './audit';
import { toCsvFile } from './csv';
import { getDb, saveDb } from './db';
import { delay, fail } from './mockServer';
import type { MasterDb, MockBackup, MockSchemaUpgrade, MockTenant } from './model';
import {
  advanceUpgrades,
  backupFileText,
  createBackup,
  createFailedBackup,
  parseBackupFile,
  planUpgradeRun,
  summarize,
  visibleUpgrades,
} from './operations';
import { MOCK_QUOTA_KEYS, requireSystemAdmin, tenantById, usageMetricsOf, usageOf } from './platformContext';
import { matchesQuery, paginate } from './query';
import { LATEST_SCHEMA_VERSION } from './seed/master';
import { packageOf, tenantDbOf } from './tenantContext';

/** Từ mức này (phần trăm) là "sắp chạm" (02 SCR-21 mục d). */
const NEAR_PERCENT = 90;
/** Quá mức này (phần trăm) là "đã vượt". */
const FULL_PERCENT = 100;
/** Trạng thái chưa khởi tạo xong — không sao lưu, không phục hồi được (02 SCR-23 mục b). */
const NOT_PROVISIONED = ['PENDING', 'PROVISIONING', 'PROVISION_FAILED'];
/** Đuôi tệp bản sao được nhận (02 SCR-23 mục d). */
const BACKUP_EXTENSIONS = ['.sql', '.zip'];
/** Dung lượng tối đa của tệp bản sao: 2 GB. */
const MAX_BACKUP_BYTES = 2 * 1024 * 1024 * 1024;
/** Thời gian giữ tạm tệp tải lên chờ phục hồi: 30 phút (07 EP-03-40). */
const UPLOAD_KEEP_MS = 30 * 60_000;
/** Thời gian chạy thêm của sao lưu, phục hồi ở mock — đủ lâu để thấy thanh tiến trình và màn bị khoá (02 SCR-23 mục f). */
const LONG_TASK_MS = 1_200;
/** Nhãn tiếng Việt của bảy hạn mức — dùng cho tiêu đề cột tệp xuất. */
const QUOTA_LABELS = viPlatform.quota.label as Record<QuotaKey, string>;

// ─── Giám sát mức sử dụng ─────────────────────────────────────────────────────────────────────────

/** Dòng giám sát của một tenant trong tháng; `null` khi tenant chưa có số liệu tháng đó. */
function usageRowOf(tenant: MockTenant, month: string): UsageRow | null {
  const usage = usageOf(tenant, month);
  if (!usage) return null;
  const pkg = packageOf(tenant);
  const metrics = usageMetricsOf(pkg, usage);
  const percents = Object.values(metrics)
    .map((metric) => metric.percent)
    .filter((percent): percent is number => percent !== null);
  return {
    tenantId: tenant.id,
    tenantCode: tenant.code,
    tenantName: tenant.name,
    packageId: pkg.id,
    packageName: pkg.packageName,
    metrics,
    maxPercent: percents.length > 0 ? Math.max(...percents) : null,
    updatedAt: usage.updatedAt,
  };
}

/** `true` khi tenant vượt ít nhất một hạn mức (FR-07 kịch bản 2). */
function isExceeded(row: UsageRow): boolean {
  return (row.maxPercent ?? 0) > FULL_PERCENT;
}

/** `true` khi có hạn mức từ 90 % tới 100 % và không hạn mức nào vượt. */
function isNear(row: UsageRow): boolean {
  const max = row.maxPercent ?? 0;
  return max >= NEAR_PERCENT && max <= FULL_PERCENT;
}

/** Mọi dòng giám sát của tháng (chưa lọc mức, chưa phân trang). */
function usageRowsOfMonth(month: string): UsageRow[] {
  return getDb()
    .master.tenants.map((tenant) => usageRowOf(tenant, month))
    .filter((row): row is UsageRow => row !== null);
}

/** Lọc theo gói, từ khoá và mức sử dụng. */
function filterUsageRows(rows: UsageRow[], filter: UsageFilter): UsageRow[] {
  return rows
    .filter((row) => !filter.packageId?.length || filter.packageId.includes(row.packageId))
    .filter((row) => matchesQuery(filter.q, row.tenantName, row.tenantCode))
    .filter((row) => filter.level === 'ALL' || (filter.level === 'EXCEEDED' ? isExceeded(row) : isNear(row)));
}

/** Kiểm kỳ `yyyy-MM`, không vượt tháng hiện tại → sai thì 400 MSG-58. */
function requireMonth(endpoint: EndpointCode, month: string): void {
  const isValid = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= new Date().toISOString().slice(0, 7);
  if (!isValid) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'month', message: '' }] });
}

/** Hàm lấy giá trị để sắp bảng giám sát: tỷ lệ cao nhất, tên doanh nghiệp, hoặc phần trăm của từng hạn mức. */
function usageSortGetters() {
  const getters: Record<string, (row: UsageRow) => string | number | null> = {
    maxPercent: (row) => row.maxPercent,
    tenantName: (row) => row.tenantName,
  };
  for (const key of MOCK_QUOTA_KEYS) getters[key] = (row) => row.metrics[key].percent;
  return getters;
}

/** Ô "đã dùng/hạn mức (phần trăm)" của tệp xuất. */
function usageCell(row: UsageRow, key: QuotaKey): string {
  const { used, limit, percent } = row.metrics[key];
  if (limit === 0) return '—';
  const limitText = limit === null ? 'không giới hạn' : String(limit);
  const percentText = percent === null ? '' : ` (${percent}%)`;
  return `${used}/${limitText}${percentText}`;
}

// ─── Nâng cấp cấu trúc ────────────────────────────────────────────────────────────────────────────

/** Bỏ các trường chỉ có ở mock khỏi dòng nâng cấp trước khi trả về. */
function toUpgradeRow(row: MockSchemaUpgrade): SchemaUpgradeRow {
  const { plannedEndAt: _plannedEndAt, plannedFailure: _plannedFailure, triggeredByAdminId: _admin, ...rest } = row;
  return rest;
}

/** Dòng nâng cấp gần nhất đã xảy ra của một tenant; `null` khi chưa chạy lần nào. */
function lastRunOf(master: MasterDb, tenantId: number): SchemaUpgradeRow | null {
  const rows = visibleUpgrades(master)
    .filter((row) => row.tenantId === tenantId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id - a.id);
  const latest = rows[0];
  return latest ? toUpgradeRow(latest) : null;
}

/** Phiên bản của một tenant kèm lần chạy gần nhất. */
function toSchemaTenantRow(master: MasterDb, tenant: MockTenant): SchemaTenantRow {
  return {
    tenantId: tenant.id,
    tenantCode: tenant.code,
    tenantName: tenant.name,
    tenantStatus: tenant.status,
    schemaVersion: tenant.schemaVersion,
    lastRun: lastRunOf(master, tenant.id),
  };
}

// ─── Sao lưu, phục hồi ────────────────────────────────────────────────────────────────────────────

/** Bản sao lưu đổi sang dòng phản hồi: thay khoá người bấm bằng họ tên, bỏ bản chụp. */
function toBackupRow(master: MasterDb, backup: MockBackup): BackupRow {
  const admin = master.systemAdmins.find((candidate) => candidate.id === backup.createdByAdminId);
  return {
    id: backup.id,
    backupType: backup.backupType,
    status: backup.status,
    fileName: backup.fileName,
    fileSizeBytes: backup.fileSizeBytes,
    schemaVersion: backup.schemaVersion,
    startedAt: backup.startedAt,
    createdBy: admin ? { id: admin.id, fullName: admin.fullName } : null,
  };
}

/** Tenant đã khởi tạo xong; chưa xong → 409 MSG-34 (giao diện chỉ cho chọn tenant đã khởi tạo xong). */
function requireProvisioned(endpoint: EndpointCode, tenant: MockTenant): void {
  if (NOT_PROVISIONED.includes(tenant.status)) fail(endpoint, 409, 'MSG-34');
}

/** Bỏ các tệp tải lên đã quá 30 phút. */
function dropExpiredUploads(master: MasterDb, now: number): void {
  master.restoreUploads = master.restoreUploads.filter((upload) => upload.expiresAt > now);
}

/** `true` khi tên tệp có đuôi `.sql` hoặc `.zip`. */
function hasBackupExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return BACKUP_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

/** Chờ thêm như một tác vụ dài của máy chủ (xuất, nạp dữ liệu). */
function longTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, LONG_TASK_MS));
}

/** Mã tệp tải lên — chỉ cần duy nhất trong mock. */
function newUploadId(now: number): string {
  return `upl-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Bộ điều hợp mock của cổng vận hành. */
export const operationsMockApi: OperationsApi = {
  async listUsages({ page, size, sort, ...filter }) {
    await delay();
    requireSystemAdmin('EP-03-32');
    requireMonth('EP-03-32', filter.month);
    const monthRows = usageRowsOfMonth(filter.month);
    const summary: UsageSummary = {
      exceededCount: monthRows.filter(isExceeded).length,
      nearCount: monthRows.filter(isNear).length,
      periodHasData: monthRows.length > 0,
    };
    const rows = filterUsageRows(monthRows, filter);
    const result = paginate('EP-03-32', rows, { page, size, sort }, usageSortGetters(), 'maxPercent,desc');
    return { ...result, summary };
  },

  async exportUsages(filter) {
    await delay();
    requireSystemAdmin('EP-03-33');
    requireMonth('EP-03-33', filter.month);
    const rows = filterUsageRows(usageRowsOfMonth(filter.month), filter);
    const header = ['Doanh nghiệp', 'Mã', 'Gói', ...MOCK_QUOTA_KEYS.map((key) => QUOTA_LABELS[key]), 'Cập nhật lần cuối (UTC)'];
    const cells = rows.map((row) => [
      row.tenantName,
      row.tenantCode,
      row.packageName,
      ...MOCK_QUOTA_KEYS.map((key) => usageCell(row, key)),
      row.updatedAt,
    ]);
    return toCsvFile(header, cells, `muc-su-dung-${filter.month}.csv`);
  },

  async getSchemaVersions() {
    await delay();
    requireSystemAdmin('EP-03-34');
    const master = getDb().master;
    if (advanceUpgrades(master)) saveDb();
    // Tenant đã xoá dữ liệu không còn vùng dữ liệu để nâng cấp
    const tenants = master.tenants.filter((tenant) => tenant.dataDeletedAt === null);
    return { targetVersion: LATEST_SCHEMA_VERSION, tenants: tenants.map((tenant) => toSchemaTenantRow(master, tenant)) };
  },

  async startSchemaUpgrade(tenantIds) {
    await delay();
    const admin = requireSystemAdmin('EP-03-35');
    if (tenantIds.length === 0) fail('EP-03-35', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'tenantIds', message: '' }] });
    const master = getDb().master;
    const tenants = tenantIds.map((id) => tenantById('EP-03-35', id));
    const runCode = crypto.randomUUID();
    planUpgradeRun(master, { runCode, tenants, adminId: admin.id, startAt: Date.now() });
    saveDb();
    return { runCode };
  },

  async listSchemaUpgrades(runCode) {
    await delay();
    requireSystemAdmin('EP-03-36');
    const master = getDb().master;
    if (advanceUpgrades(master)) saveDb();
    const rows = visibleUpgrades(master)
      .filter((row) => row.runCode === runCode)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id - b.id)
      .map(toUpgradeRow);
    return paginate('EP-03-36', rows, { page: 0, size: 100 }, {}, null);
  },

  async listBackups(tenantId, page, size) {
    await delay();
    requireSystemAdmin('EP-03-37');
    const master = getDb().master;
    tenantById('EP-03-37', tenantId);
    const rows = master.backups
      .filter((backup) => backup.tenantId === tenantId && backup.status !== 'RUNNING')
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id - a.id)
      .map((backup) => toBackupRow(master, backup));
    return paginate('EP-03-37', rows, { page, size }, {}, null);
  },

  async createBackup(tenantId) {
    await longTask();
    const admin = requireSystemAdmin('EP-03-38');
    const master = getDb().master;
    const tenant = tenantById('EP-03-38', tenantId);
    requireProvisioned('EP-03-38', tenant);
    const db = tenantDbOf(tenant.code);
    const input = { type: 'MANUAL' as const, adminId: admin.id, at: Date.now() };
    if (tenant.unreachable || !db) {
      // Lần thử lỗi vẫn được ghi lại — nguồn cảnh báo BACKUP_FAILED; giao diện chỉ thấy MSG-51, không thấy tên máy chủ
      createFailedBackup(master, tenant, input, 'Không mở được kết nối tới vùng dữ liệu');
      saveDb();
      fail('EP-03-38', 503, 'MSG-51');
    }
    const backup = createBackup(master, tenant, db, input);
    recordPlatformAudit(master, {
      actorAdminId: admin.id,
      tenantId: tenant.id,
      action: 'BACKUP',
      targetType: 'BACKUP',
      targetId: backup.fileName ?? String(backup.id),
      detail: `Sao lưu thủ công · phiên bản cấu trúc V${backup.schemaVersion ?? '?'}`,
    });
    saveDb();
    return toBackupRow(master, backup);
  },

  async downloadBackup(backupId) {
    await delay();
    requireSystemAdmin('EP-03-39');
    const master = getDb().master;
    const backup = master.backups.find((candidate) => candidate.id === backupId);
    if (!backup) fail('EP-03-39', 404, 'MSG-32');
    if (backup.status === 'PURGED') fail('EP-03-39', 422, 'MSG-56');
    const tenant = tenantById('EP-03-39', backup.tenantId);
    if (!backup.snapshot || !backup.fileName) fail('EP-03-39', 404, 'MSG-32');
    const text = backupFileText(tenant.code, backup, backup.snapshot);
    return { blob: new Blob([text], { type: 'application/sql' }), filename: backup.fileName };
  },

  async inspectRestore(tenantId, file) {
    await delay();
    requireSystemAdmin('EP-03-40');
    const master = getDb().master;
    const tenant = tenantById('EP-03-40', tenantId);
    requireProvisioned('EP-03-40', tenant);
    const now = Date.now();
    dropExpiredUploads(master, now);
    if (!hasBackupExtension(file.name) || file.size > MAX_BACKUP_BYTES) fail('EP-03-40', 400, 'MSG-54');
    const parsed = parseBackupFile(await file.text());
    if (!parsed) fail('EP-03-40', 400, 'MSG-54');
    if (parsed.tenantCode !== tenant.code) {
      fail('EP-03-40', 422, 'MSG-55', { params: { maTrongTep: parsed.tenantCode, maDich: tenant.code } });
    }
    const current = tenantDbOf(tenant.code);
    const uploadId = newUploadId(now);
    master.restoreUploads.push({
      uploadId,
      tenantId: tenant.id,
      fileName: file.name,
      backedUpAt: parsed.backedUpAt,
      schemaVersion: parsed.schemaVersion,
      snapshot: parsed.snapshot,
      expiresAt: now + UPLOAD_KEEP_MS,
    });
    saveDb();
    return {
      uploadId,
      tenantCodeInFile: parsed.tenantCode,
      backedUpAt: parsed.backedUpAt,
      schemaVersion: parsed.schemaVersion,
      matchesTarget: true,
      fileSummary: summarize(parsed.snapshot),
      currentSummary: current ? summarize(current) : { users: 0, tickets: 0, documents: 0 },
    };
  },

  async restoreTenant(tenantId, input) {
    await longTask();
    const admin = requireSystemAdmin('EP-03-41');
    const mockDb = getDb();
    const master = mockDb.master;
    const tenant = tenantById('EP-03-41', tenantId);
    requireProvisioned('EP-03-41', tenant);
    if (input.confirmCode !== tenant.code || input.acknowledgeBackedUp !== true) {
      fail('EP-03-41', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'confirmCode', message: '' }] });
    }
    dropExpiredUploads(master, Date.now());
    const upload = master.restoreUploads.find((candidate) => candidate.uploadId === input.uploadId && candidate.tenantId === tenant.id);
    if (input.source !== 'UPLOAD' || !upload) fail('EP-03-41', 404, 'MSG-32');
    const current = tenantDbOf(tenant.code);
    if (tenant.unreachable || !current) fail('EP-03-41', 503, 'MSG-51');

    // 07 EP-03-41: tự sao lưu hiện trạng thành bản PRE_RESTORE TRƯỚC khi ghi đè
    const preRestore = createBackup(master, tenant, current, { type: 'PRE_RESTORE', adminId: admin.id, at: Date.now() });
    mockDb.tenantDbs[tenant.code] = structuredClone(upload.snapshot);
    // Tệp cũ mang phiên bản cấu trúc cũ — SCR-22 sẽ thấy tenant cần nâng cấp lại
    if (upload.schemaVersion) tenant.schemaVersion = upload.schemaVersion;
    master.restoreUploads = master.restoreUploads.filter((candidate) => candidate.uploadId !== upload.uploadId);
    recordPlatformAudit(master, {
      actorAdminId: admin.id,
      tenantId: tenant.id,
      action: 'RESTORE',
      targetType: 'BACKUP',
      targetId: upload.fileName,
      detail: `Phục hồi về thời điểm ${upload.backedUpAt} từ tệp ${upload.fileName} · bản tự sao lưu trước đó: ${preRestore.fileName ?? ''}`,
    });
    saveDb();
  },
};
