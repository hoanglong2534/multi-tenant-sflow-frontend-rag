/**
 * Bộ điều hợp MOCK của nhật ký tenant — cùng giao diện AuditApi, cùng hành vi 07 §5:
 * quyền AUDIT_VIEW · chỉ vùng dữ liệu của tenant phiên (cô lập do chính ranh giới vùng, không do điều kiện lọc — FR-77 kịch bản 3)
 * · khoảng ngày tối đa 12 tháng → 400 · xuất tối đa 50.000 dòng → 400.
 * Xuất tệp ở mock trả CSV (UTF-8 có BOM, mở được bằng Excel); máy chủ thật trả xlsx bằng Apache POI (07 §1.10).
 */
import type { EndpointCode } from '@/lib/api/envelope';
import viCommon from '@/locales/vi/common.json';
import { requirePermission } from '@/testing/mocks/guard';
import { delay, fail } from '@/testing/mocks/mockServer';
import type { MockAuditLog, TenantDb } from '@/testing/mocks/model';
import { paginate } from '@/testing/mocks/query';
import { tenantSession } from '@/testing/mocks/tenantContext';
import type { AuditAction } from '@/types/enums';

import type { AuditLogFilter, AuditLogRow } from '../types/audit';

import type { AuditApi } from './auditApi';

/** Khoảng tra cứu tối đa, tính bằng ngày — 12 tháng của thời hạn giữ nhật ký (NFR-42), lấy năm nhuận cho rộng tay. */
const MAX_RANGE_DAYS = 366;
/** Trần số dòng một lần xuất tệp (07 EP-02-02). */
const MAX_EXPORT_ROWS = 50_000;
const DAY_MS = 86_400_000;
/** Lệch giờ Việt Nam so với UTC — ngày lọc là ngày theo giờ Việt Nam. */
const VIETNAM_OFFSET = '+07:00';
const ACTION_LABELS = viCommon.audit.action as Record<AuditAction, string>;
const CSV_HEADER = [
  'Thời điểm (UTC)',
  'Người thực hiện',
  'Loại thao tác',
  'Loại đối tượng',
  'Mã đối tượng',
  'Tên đối tượng',
  'Nội dung thay đổi',
  'Địa chỉ truy cập',
];

/**
 * Đổi khoảng ngày lọc thành hai mốc UTC [00:00 ngày đầu, 00:00 ngày sau ngày cuối) theo giờ Việt Nam.
 * Khoảng sai (ngày đầu sau ngày cuối, quá 12 tháng) → 400 MSG-58.
 */
function toUtcRange(endpoint: EndpointCode, { from, to }: AuditLogFilter): [string, string] {
  const start = new Date(`${from}T00:00:00${VIETNAM_OFFSET}`);
  const lastDayStart = new Date(`${to}T00:00:00${VIETNAM_OFFSET}`);
  const end = new Date(lastDayStart.getTime() + DAY_MS);
  const days = (end.getTime() - start.getTime()) / DAY_MS;
  const isValid = !Number.isNaN(days) && days >= 1 && days <= MAX_RANGE_DAYS;
  if (!isValid) {
    fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'to', message: '' }] });
  }
  return [start.toISOString(), end.toISOString()];
}

/** Lọc nhật ký của tenant theo khoảng ngày, người thực hiện, loại thao tác; trả về mới nhất trước. */
function filterRows(endpoint: EndpointCode, db: TenantDb, filter: AuditLogFilter): MockAuditLog[] {
  const [start, end] = toUtcRange(endpoint, filter);
  return db.auditLogs
    .filter((row) => row.createdAt >= start && row.createdAt < end)
    .filter((row) => filter.actorUserId === undefined || row.actorUserId === filter.actorUserId)
    .filter((row) => !filter.action?.length || filter.action.includes(row.action))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}

/** Đổi một dòng bảng thành dòng phản hồi: thay khoá người thực hiện bằng họ tên. */
function toRow(db: TenantDb, row: MockAuditLog): AuditLogRow {
  const actor = row.actorUserId === null ? undefined : db.users.find((user) => user.id === row.actorUserId);
  return {
    id: row.id,
    createdAt: row.createdAt,
    actor: actor ? { id: actor.id, fullName: actor.fullName } : null,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    targetLabel: row.targetLabel,
    detail: row.detail,
    ipAddress: row.ipAddress,
  };
}

/** Một ô CSV: bọc ngoặc kép khi có dấu phẩy, ngoặc kép hoặc xuống dòng. */
function csvCell(value: string | null): string {
  const text = value ?? '';
  const needsQuotes = /[",\n]/.test(text);
  return needsQuotes ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Một dòng CSV của một dòng nhật ký. */
function csvLine(row: AuditLogRow): string {
  const cells = [
    row.createdAt,
    row.actor?.fullName ?? 'Hệ thống',
    ACTION_LABELS[row.action],
    row.targetType,
    row.targetId,
    row.targetLabel,
    row.detail,
    row.ipAddress,
  ];
  return cells.map(csvCell).join(',');
}

/** Bộ điều hợp mock của cổng nhật ký tenant. */
export const auditMockApi: AuditApi = {
  async listAuditLogs({ page, size, ...filter }) {
    await delay();
    const { db, user } = tenantSession('EP-02-01');
    requirePermission('EP-02-01', user, 'AUDIT_VIEW');
    const rows = filterRows('EP-02-01', db, filter).map((row) => toRow(db, row));
    const result = paginate('EP-02-01', rows, { page, size }, {}, null);
    return { ...result, meta: { ...result.meta, sort: 'createdAt,desc' } };
  },

  async exportAuditLogs(filter) {
    await delay();
    const { db, user } = tenantSession('EP-02-02');
    requirePermission('EP-02-02', user, 'AUDIT_VIEW');
    const rows = filterRows('EP-02-02', db, filter);
    if (rows.length > MAX_EXPORT_ROWS) {
      fail('EP-02-02', 400, 'MSG-58', { params: { n: 1 } });
    }
    const lines = rows.map((row) => csvLine(toRow(db, row)));
    const csv = [CSV_HEADER.join(','), ...lines].join('\r\n');
    // BOM ở đầu để Excel nhận ra UTF-8 và hiện đúng dấu tiếng Việt
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    return { blob, filename: `nhat-ky-tenant-${filter.from}-${filter.to}.csv` };
  },
};
