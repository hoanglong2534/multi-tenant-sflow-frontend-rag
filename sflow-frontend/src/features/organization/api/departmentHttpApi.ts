/** Bộ điều hợp HTTP của đơn vị tổ chức. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { DepartmentNode, DepartmentRow } from '../types/organization';

import type { DepartmentApi } from './departmentApi';

/** Bộ điều hợp HTTP của cổng đơn vị tổ chức — gọi máy chủ thật. */
export const departmentHttpApi: DepartmentApi = {
  getDepartmentTree: () => http.getList<DepartmentNode>('EP-05-07', apiPaths.tenantDirect('/orgs/departments/tree')),
  listDepartments: ({ levelId, withoutManager, ...page }) =>
    http.getPage<DepartmentRow>('EP-05-06', apiPaths.tenant('/departments'), {
      params: toPageParams(page, {
        levelId: levelId === undefined ? undefined : String(levelId),
        withoutManager: withoutManager ? 'true' : undefined,
      }),
    }),
  createDepartment: (input) => http.post<DepartmentRow>('EP-05-08', apiPaths.tenant('/departments'), input),
  updateDepartment: (id, input) =>
    http.put<DepartmentRow>('EP-05-09', apiPaths.tenant(`/departments/${id}`), input),
  moveDepartment: (id, input) =>
    http.patch<DepartmentRow>('EP-05-10', apiPaths.tenantDirect(`/orgs/departments/${id}/parent`), input),
  deleteDepartment: (id) => http.delete<void>('EP-05-11', apiPaths.tenant(`/departments/${id}`)),
};
