/** Bộ điều hợp HTTP của nhân viên. */
import type { PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { PersonalData, UserCreateResult, UserProfile, UserQuery, UserQuota, UserRow } from '../types/user';

import type { UserApi } from './userApi';

/** Dựng tham số bảng nhân viên — bộ lọc nhiều giá trị gửi lặp tham số. */
function userParams(query: UserQuery): URLSearchParams {
  const toStrings = (values?: (number | string)[]) => values?.map(String);
  return toPageParams(query, {
    departmentId: toStrings(query.departmentId),
    positionId: toStrings(query.positionId),
    roleId: toStrings(query.roleId),
    status: query.status,
  });
}

/** Bộ điều hợp HTTP của cổng nhân viên — gọi máy chủ thật. */
export const userHttpApi: UserApi = {
  listUsers: async (query) => {
    const page = await http.getPage<UserRow>('EP-05-22', apiPaths.tenant('/users'), { params: userParams(query) });
    const meta = page.meta as PageMeta & { quota?: UserQuota | null };
    return { ...page, quota: meta.quota ?? undefined };
  },
  exportUsers: (query) => http.download('EP-05-23', apiPaths.tenant('/users/export'), 'nhan-vien.xlsx', { params: userParams(query) }),
  getUser: (id) => http.get<UserProfile>('EP-05-24', apiPaths.tenant(`/users/${id}`)),
  createUser: (input) => http.post<UserCreateResult>('EP-05-25', apiPaths.tenant('/users'), input),
  updateUser: (id, input) => http.put<UserProfile>('EP-05-26', apiPaths.tenant(`/users/${id}`), input),
  changeStatus: (id, input) => http.patch<void>('EP-05-27', apiPaths.tenant(`/users/${id}/status`), input),
  unlockLogin: (id) => http.post<void>('EP-05-28', apiPaths.tenant(`/users/${id}/unlock-login`)),
  resetPassword: (id, input) => http.post<{ mailSent: boolean }>('EP-05-29', apiPaths.tenant(`/users/${id}/reset-password`), input),
  deleteUser: (id, reason) => http.delete<void>('EP-05-30', apiPaths.tenant(`/users/${id}`), { reason }),
  assignRoles: (id, roleIds) => http.put<void>('EP-05-31', apiPaths.tenant(`/users/${id}/roles`), { roleIds }),
  assignRolesBulk: (input) => http.post<{ updated: number }>('EP-05-32', apiPaths.tenant('/users/role-assignments'), input),
  exportPersonalDataFile: (id) =>
    http.download('EP-05-33', apiPaths.tenant(`/users/${id}/personal-data`), `du-lieu-ca-nhan-${id}.xlsx`, {
      params: { format: 'xlsx' },
    }),
  getPersonalData: (id) => http.get<PersonalData>('EP-05-33', apiPaths.tenant(`/users/${id}/personal-data`), { params: { format: 'json' } }),
  anonymizeUser: (id, input) => http.post<void>('EP-05-34', apiPaths.tenant(`/users/${id}/anonymize`), input),
};
