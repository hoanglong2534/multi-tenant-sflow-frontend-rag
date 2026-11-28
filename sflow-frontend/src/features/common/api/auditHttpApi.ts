/** Bộ điều hợp HTTP của nhật ký hoạt động doanh nghiệp: tra cứu và xuất tệp. */
import { http } from '@/lib/api/http';
import { toFilterParams, toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { AuditLogFilter, AuditLogRow } from '../types/audit';

import type { AuditApi } from './auditApi';

/** Đổi bộ lọc thành tham số truy vấn (mọi giá trị là chuỗi). */
function filterParams({ from, to, actorUserId, action }: AuditLogFilter) {
  const actor = actorUserId === undefined ? undefined : String(actorUserId);
  return { from, to, actorUserId: actor, action };
}

/** Bộ điều hợp HTTP của cổng nhật ký tenant — gọi máy chủ thật. */
export const auditHttpApi: AuditApi = {
  listAuditLogs: ({ page, size, ...filter }) =>
    http.getPage<AuditLogRow>('EP-02-01', apiPaths.tenantDirect('/audit-logs'), {
      params: toPageParams({ page, size, sort: ['createdAt,desc'] }, filterParams(filter)),
    }),
  exportAuditLogs: (filter) => {
    const fallbackName = `nhat-ky-tenant-${filter.from}-${filter.to}.xlsx`;
    return http.download('EP-02-02', apiPaths.tenantDirect('/audit-logs/export'), fallbackName, {
      params: toFilterParams(filterParams(filter)),
    });
  },
};
