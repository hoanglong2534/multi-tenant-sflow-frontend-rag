/** Bộ điều hợp HTTP của vai trò. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { RoleOption } from '../types/organization';

import type { RoleApi } from './roleApi';

/** Bộ điều hợp HTTP của cổng vai trò — gọi máy chủ thật. */
export const roleHttpApi: RoleApi = {
  listRoles: (query) => http.getPage<RoleOption>('EP-05-16', apiPaths.tenant('/roles'), { params: toPageParams(query) }),
};
