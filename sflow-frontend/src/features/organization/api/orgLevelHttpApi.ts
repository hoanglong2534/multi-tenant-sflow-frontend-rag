/** Bộ điều hợp HTTP của cấp tổ chức. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { OrgLevel } from '../types/organization';

import type { OrgLevelApi } from './orgLevelApi';

/** Bộ điều hợp HTTP của cổng cấp tổ chức — gọi máy chủ thật. */
export const orgLevelHttpApi: OrgLevelApi = {
  listOrgLevels: () => http.getList<OrgLevel>('EP-05-01', apiPaths.tenantDirect('/orgs/levels')),
  createOrgLevel: (input) => http.post<OrgLevel>('EP-05-02', apiPaths.tenantDirect('/orgs/levels'), input),
  updateOrgLevel: (id, input) => http.put<OrgLevel>('EP-05-03', apiPaths.tenantDirect(`/orgs/levels/${id}`), input),
  reorderOrgLevels: (orderedIds) => http.put<OrgLevel[]>('EP-05-04', apiPaths.tenantDirect('/orgs/levels/order'), { orderedIds }),
  deleteOrgLevel: (id) => http.delete<void>('EP-05-05', apiPaths.tenantDirect(`/orgs/levels/${id}`)),
};
