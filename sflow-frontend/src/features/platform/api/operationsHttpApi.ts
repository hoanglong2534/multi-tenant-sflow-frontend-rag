/** Bộ điều hợp HTTP của vận hành nền tảng: giám sát, nâng cấp cấu trúc, sao lưu và phục hồi. */
import type { PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { BackupRow, RestoreInspection, SchemaUpgradeRow, SchemaVersions, UsageFilter, UsageRow, UsageSummary } from '../types/operations';

import type { OperationsApi } from './operationsApi';

/** Đủ lấy hết dòng của một lần nâng cấp trong một trang (một lần chạy dưới 100 doanh nghiệp). */
const UPGRADE_ROWS_PER_RUN = 100;

/** Đổi bộ lọc giám sát thành tham số truy vấn; `level` gửi dưới tên `filter` như máy chủ nhận. */
function usageParams({ month, level, packageId, q }: UsageFilter) {
  return { month, filter: level, packageId: packageId?.map(String), q };
}

/** Bộ điều hợp HTTP của cổng vận hành — gọi máy chủ thật. */
export const operationsHttpApi: OperationsApi = {
  async listUsages({ page, size, sort, ...filter }) {
    const result = await http.getPage<UsageRow>('EP-03-32', apiPaths.admin('/usages'), {
      params: toPageParams({ page, size, sort }, usageParams(filter)),
    });
    const meta = result.meta as PageMeta & { summary?: UsageSummary | null };
    return { ...result, summary: meta.summary ?? undefined };
  },
  exportUsages: (filter) =>
    http.download('EP-03-33', apiPaths.admin('/usages/export'), `muc-su-dung-${filter.month}.xlsx`, {
      params: toPageParams({}, usageParams(filter)),
    }),
  getSchemaVersions: () => http.get<SchemaVersions>('EP-03-34', apiPaths.admin('/schema/versions')),
  startSchemaUpgrade: (tenantIds) => http.post<{ runCode: string }>('EP-03-35', apiPaths.admin('/schema/upgrades'), { tenantIds }),
  listSchemaUpgrades: (runCode) =>
    http.getPage<SchemaUpgradeRow>('EP-03-36', apiPaths.admin('/schema/upgrades'), {
      params: toPageParams({ page: 0, size: UPGRADE_ROWS_PER_RUN }, { runCode }),
    }),
  listBackups: (tenantId, page, size) =>
    http.getPage<BackupRow>('EP-03-37', apiPaths.admin(`/tenants/${tenantId}/backups`), { params: toPageParams({ page, size }) }),
  createBackup: (tenantId) => http.post<BackupRow>('EP-03-38', apiPaths.admin(`/tenants/${tenantId}/backups`)),
  downloadBackup: (backupId) => http.download('EP-03-39', apiPaths.admin(`/backups/${backupId}/file`), `ban-sao-${backupId}.sql.gz`),
  inspectRestore: (tenantId, file) => {
    const body = new FormData();
    body.append('file', file);
    return http.post<RestoreInspection>('EP-03-40', apiPaths.admin(`/tenants/${tenantId}/restore/inspect`), body);
  },
  restoreTenant: (tenantId, input) => http.post<void>('EP-03-41', apiPaths.admin(`/tenants/${tenantId}/restore`), input),
};
