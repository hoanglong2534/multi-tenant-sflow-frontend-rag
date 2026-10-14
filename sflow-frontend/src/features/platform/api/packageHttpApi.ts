/** Bộ điều hợp HTTP của cổng gói dịch vụ — 07 §7.1 (EP-03-01 → 07). */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { LimitImpactRow, ServicePackage } from '../types/package';

import type { PackageApi } from './packageApi';

/** Bộ điều hợp HTTP của cổng gói dịch vụ — gọi máy chủ thật. */
export const packageHttpApi: PackageApi = {
  listPackages: ({ active, ...page }) => {
    const activeFilter = active === undefined ? undefined : String(active);
    return http.getPage<ServicePackage>('EP-03-01', apiPaths.admin('/packages'), {
      params: toPageParams(page, { active: activeFilter }),
    });
  },
  getPackage: (id) => http.get<ServicePackage>('EP-03-02', apiPaths.admin(`/packages/${id}`)),
  createPackage: (input) => http.post<ServicePackage>('EP-03-03', apiPaths.admin('/packages'), input),
  updatePackage: (id, input) => http.put<ServicePackage>('EP-03-04', apiPaths.admin(`/packages/${id}`), input),
  setPackageActive: (id, isActive) =>
    http.patch<ServicePackage>('EP-03-05', apiPaths.admin(`/packages/${id}/status`), { isActive }),
  async deletePackage(id) {
    await http.delete<null>('EP-03-06', apiPaths.admin(`/packages/${id}`));
  },
  previewLimitImpact: (id, quotas) =>
    http.post<LimitImpactRow[]>('EP-03-07', apiPaths.admin(`/packages/${id}/limit-impact`), quotas),
};
