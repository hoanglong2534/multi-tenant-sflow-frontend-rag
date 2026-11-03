/**
 * Bộ điều hợp MOCK của nhật ký hoạt động doanh nghiệp — cùng giao diện AuditApi, cùng hành vi máy chủ thật:
 * cần quyền xem nhật ký · chỉ đọc vùng dữ liệu của doanh nghiệp trong phiên (cô lập do chính ranh giới vùng, không do điều
 * kiện lọc) · khoảng ngày tối đa 12 tháng → 400 · xuất tối đa 50.000 dòng → 400.
 * Xuất tệp ở mock trả CSV (UTF-8 có BOM, mở được bằng Excel); máy chủ thật trả xlsx bằng Apache POI — giao diện tự chọn,
 * chờ duyệt (EP-02-02).
 */
import type { AuditApi } from '@/features/common/api/auditApi';
import type { AuditLogFilter, AuditLogRow } from '@/features/common/types/audit';
import type { EndpointCode } from '@/lib/api/envelope';
import viCommon from '@/locales/vi/common.json';
import type { AuditAction } from '@/types/enums';

import { toXlsxFile } from './xlsx';
import { requirePermission } from './guard';
import { delay, fail } from './mockServer';
import type { MockAuditLog, TenantDb } from './model';
import { paginate, toUtcDayRange } from './query';
import { tenantSession } from './tenantContext';

/** Trần số dòng một lần xuất tệp. */
const MAX_EXPORT_ROWS = 50_000;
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

/** Lọc nhật ký của tenant theo khoảng ngày, người thực hiện, loại thao tác; trả về mới nhất trước. */
function filterRows(endpoint: EndpointCode, db: TenantDb, filter: AuditLogFilter): MockAuditLog[] {
  const [start, end] = toUtcDayRange(endpoint, filter.from, filter.to);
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

/** Các ô CSV của một dòng nhật ký. */
function csvCells(row: AuditLogRow): (string | null)[] {
  return [
    row.createdAt,
    row.actor?.fullName ?? 'Hệ thống',
    ACTION_LABELS[row.action],
    row.targetType,
    row.targetId,
    row.targetLabel,
    row.detail,
    row.ipAddress,
  ];
}

/** Bộ điều hợp mock của cổng nhật ký tenant. */
export const auditMockApi: AuditApi = {
  async listAuditLogs({ page, size, ...filter }) {
    await delay();
    const { db, user } = tenantSession('EP-02-01');
    requirePermission('EP-02-01', db, user, 'AUDIT_VIEW');
    const rows = filterRows('EP-02-01', db, filter).map((row) => toRow(db, row));
    const result = paginate('EP-02-01', rows, { page, size }, {}, null);
    return { ...result, meta: { ...result.meta, sort: 'createdAt,desc' } };
  },

  async exportAuditLogs(filter) {
    await delay();
    const { db, user } = tenantSession('EP-02-02');
    requirePermission('EP-02-02', db, user, 'AUDIT_VIEW');
    const rows = filterRows('EP-02-02', db, filter);
    if (rows.length > MAX_EXPORT_ROWS) {
      fail('EP-02-02', 400, 'MSG-58', { params: { n: 1 } });
    }
    const cells = rows.map((row) => csvCells(toRow(db, row)));
    return toXlsxFile([{ name: 'Nhật ký hoạt động', header: CSV_HEADER, rows: cells }], `nhat-ky-tenant-${filter.from}-${filter.to}.xlsx`);
  },
};
