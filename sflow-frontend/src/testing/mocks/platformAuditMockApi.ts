/**
 * Bộ điều hợp MOCK của nhật ký nền tảng — cùng giao diện PlatformAuditApi, cùng hành vi máy chủ thật:
 * khoảng ngày tối đa 12 tháng → 400 · luôn mới nhất trước · doanh nghiệp đã xoá dữ liệu vẫn hiện mã. Chỉ ghi thêm:
 * không có hàm sửa hay xoá dòng nào. Xuất tệp ở mock trả CSV.
 */
import type { PlatformAuditApi } from '@/features/platform/api/platformAuditApi';
import type { PlatformAuditFilter, PlatformAuditRow } from '@/features/platform/types/operations';
import type { EndpointCode } from '@/lib/api/envelope';
import viPlatform from '@/locales/vi/a_platform.json';
import type { PlatformAuditAction } from '@/types/enums';

import { toXlsxFile } from './xlsx';
import { getDb } from './db';
import { delay, fail } from './mockServer';
import type { MasterDb, MockPlatformAuditLog } from './model';
import { requireSystemAdmin } from './platformContext';
import { paginate, toUtcDayRange } from './query';

/** Trần số dòng một lần xuất tệp — cùng mức với nhật ký doanh nghiệp. */
const MAX_EXPORT_ROWS = 50_000;
const ACTION_LABELS = viPlatform.platformAudit.action as Record<PlatformAuditAction, string>;
const CSV_HEADER = [
  'Thời điểm (UTC)',
  'Người thực hiện',
  'Loại thao tác',
  'Doanh nghiệp',
  'Loại đối tượng',
  'Mã đối tượng',
  'Nội dung thay đổi',
  'Địa chỉ truy cập',
];

/** Lọc nhật ký theo khoảng ngày, doanh nghiệp, loại thao tác; mới nhất trước. */
function filterRows(endpoint: EndpointCode, master: MasterDb, filter: PlatformAuditFilter): MockPlatformAuditLog[] {
  const [start, end] = toUtcDayRange(endpoint, filter.from, filter.to);
  return master.platformAuditLogs
    .filter((row) => row.createdAt >= start && row.createdAt < end)
    .filter((row) => filter.tenantId === undefined || row.tenantId === filter.tenantId)
    .filter((row) => !filter.action?.length || filter.action.includes(row.action))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}

/** Dòng bảng đổi sang dòng phản hồi: thay khoá người thực hiện và tenant bằng tên. */
function toRow(master: MasterDb, row: MockPlatformAuditLog): PlatformAuditRow {
  const actor = master.systemAdmins.find((admin) => admin.id === row.actorAdminId);
  const tenant = master.tenants.find((candidate) => candidate.id === row.tenantId);
  return {
    id: row.id,
    createdAt: row.createdAt,
    actor: actor ? { id: actor.id, fullName: actor.fullName } : null,
    action: row.action,
    tenant: tenant
      ? { id: tenant.id, tenantCode: tenant.code, tenantName: tenant.name, deleted: tenant.dataDeletedAt !== null }
      : null,
    targetType: row.targetType,
    targetId: row.targetId,
    detail: row.detail,
    ipAddress: row.ipAddress,
  };
}

/** Các ô CSV của một dòng nhật ký. */
function csvCells(row: PlatformAuditRow): (string | null)[] {
  return [
    row.createdAt,
    row.actor?.fullName ?? 'Hệ thống',
    ACTION_LABELS[row.action],
    row.tenant?.tenantCode ?? null,
    row.targetType,
    row.targetId,
    row.detail,
    row.ipAddress,
  ];
}

/** Bộ điều hợp mock của cổng nhật ký nền tảng. */
export const platformAuditMockApi: PlatformAuditApi = {
  async listPlatformAuditLogs({ page, size, ...filter }) {
    await delay();
    requireSystemAdmin('EP-03-42');
    const master = getDb().master;
    const rows = filterRows('EP-03-42', master, filter).map((row) => toRow(master, row));
    const result = paginate('EP-03-42', rows, { page, size }, {}, null);
    return { ...result, meta: { ...result.meta, sort: 'createdAt,desc' } };
  },

  async exportPlatformAuditLogs(filter) {
    await delay();
    requireSystemAdmin('EP-03-43');
    const master = getDb().master;
    const rows = filterRows('EP-03-43', master, filter);
    if (rows.length > MAX_EXPORT_ROWS) fail('EP-03-43', 400, 'MSG-58', { params: { n: 1 } });
    const cells = rows.map((row) => csvCells(toRow(master, row)));
    return toXlsxFile([{ name: 'Nhật ký nền tảng', header: CSV_HEADER, rows: cells }], `nhat-ky-nen-tang-${filter.from}-${filter.to}.xlsx`);
  },
};
