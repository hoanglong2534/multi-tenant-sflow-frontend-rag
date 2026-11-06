/** Bộ điều hợp HTTP của danh mục tổ chức rút gọn: gọi các API cây đơn vị, vai trò, chức danh rồi lấy phần cần dùng. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';
import type { DirectoryDepartment, DirectoryPosition, DirectoryRole } from '@/types/directory';

import type { OrgDirectoryApi } from './orgDirectoryApi';

/** Số dòng tối đa một lần lấy — doanh nghiệp hiếm khi có nhiều vai trò, chức danh hơn. */
const LIST_LIMIT = 100;

/** Bộ điều hợp HTTP của danh mục tổ chức — gọi máy chủ thật. */
export const orgDirectoryHttpApi: OrgDirectoryApi = {
  getDepartmentTree: () =>
    http.getList<DirectoryDepartment>('EP-05-07', apiPaths.tenantDirect('/orgs/departments/tree')),
  listRoles: async () => {
    const page = await http.getPage<DirectoryRole>('EP-05-16', apiPaths.tenant('/roles'), {
      params: toPageParams({ page: 0, size: LIST_LIMIT, sort: ['roleName,asc'] }),
    });
    return page.items;
  },
  listPositions: async () => {
    const page = await http.getPage<DirectoryPosition>('EP-05-12', apiPaths.tenant('/positions'), {
      params: toPageParams({ page: 0, size: LIST_LIMIT, sort: ['rankLevel,asc'] }),
    });
    return page.items;
  },
};
