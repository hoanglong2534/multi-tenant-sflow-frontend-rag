/** Bộ điều hợp HTTP của vai trò và danh mục quyền. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { PermissionGroupData, RoleDetail, RoleRow } from '../types/rbac';

import type { RoleApi } from './roleApi';

/** Bộ điều hợp HTTP của cổng vai trò — gọi máy chủ thật. */
export const roleHttpApi: RoleApi = {
  listRoles: (query) => http.getPage<RoleRow>('EP-05-16', apiPaths.tenant('/roles'), { params: toPageParams(query) }),
  getRole: (id) => http.get<RoleDetail>('EP-05-17', apiPaths.tenant(`/roles/${id}`)),
  createRole: (input) => http.post<RoleDetail>('EP-05-18', apiPaths.tenant('/roles'), input),
  updateRole: (id, input) => http.put<RoleDetail>('EP-05-19', apiPaths.tenant(`/roles/${id}`), input),
  deleteRole: (id) => http.delete<void>('EP-05-20', apiPaths.tenant(`/roles/${id}`)),
  listPermissionGroups: () => http.getList<PermissionGroupData>('EP-05-21', apiPaths.tenant('/permissions')),
};
