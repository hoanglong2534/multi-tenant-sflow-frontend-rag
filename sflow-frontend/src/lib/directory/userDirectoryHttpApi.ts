/** Bộ điều hợp HTTP của danh bạ người dùng: gọi API tìm người trong doanh nghiệp. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';
import type { UserSummary } from '@/types/directory';

import type { UserDirectoryApi } from './userDirectoryApi';

/** Bộ điều hợp HTTP của danh bạ người dùng — gọi máy chủ thật, sắp theo họ tên. */
export const userDirectoryHttpApi: UserDirectoryApi = {
  searchUsers: ({ q, status, size }) =>
    http.getPage<UserSummary>('EP-05-22', apiPaths.tenant('/users'), {
      params: toPageParams({ page: 0, size, q, sort: ['fullName,asc'] }, { status }),
    }),
};
