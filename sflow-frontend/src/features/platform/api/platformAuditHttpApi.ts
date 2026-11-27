/** Bộ điều hợp HTTP của nhật ký nền tảng: tra cứu và xuất tệp. */
import { http } from '@/lib/api/http';
import { toFilterParams, toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { PlatformAuditFilter, PlatformAuditRow } from '../types/operations';

import type { PlatformAuditApi } from './platformAuditApi';

/** Đổi bộ lọc thành tham số truy vấn; `action` lặp lại cho từng loại thao tác. */
function filterParams({ from, to, tenantId, action }: PlatformAuditFilter) {
  return { from, to, tenantId: tenantId === undefined ? undefined : String(tenantId), action };
}

/** Bộ điều hợp HTTP của cổng nhật ký nền tảng — gọi máy chủ thật. */
export const platformAuditHttpApi: PlatformAuditApi = {
  listPlatformAuditLogs: ({ page, size, ...filter }) =>
    http.getPage<PlatformAuditRow>('EP-03-42', apiPaths.admin('/audit-logs'), {
      params: toPageParams({ page, size, sort: ['createdAt,desc'] }, filterParams(filter)),
    }),
  exportPlatformAuditLogs: (filter) =>
    http.download('EP-03-43', apiPaths.admin('/audit-logs/export'), `nhat-ky-nen-tang-${filter.from}-${filter.to}.xlsx`, {
      params: toFilterParams(filterParams(filter)),
    }),
};
