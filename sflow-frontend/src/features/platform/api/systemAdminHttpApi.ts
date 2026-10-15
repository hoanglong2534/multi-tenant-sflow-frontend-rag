/** Bộ điều hợp HTTP của tài khoản quản trị nền tảng — 07 §7.6 EP-03-44 → 48. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { MailResult, SystemAdminCreateResult, SystemAdminRow } from '../types/operations';

import type { SystemAdminApi } from './systemAdminApi';

/** Bộ điều hợp HTTP của cổng tài khoản quản trị — gọi máy chủ thật. */
export const systemAdminHttpApi: SystemAdminApi = {
  listSystemAdmins: ({ status, ...page }) =>
    http.getPage<SystemAdminRow>('EP-03-44', apiPaths.admin('/system-admins'), { params: toPageParams(page, { status }) }),
  createSystemAdmin: (input) => http.post<SystemAdminCreateResult>('EP-03-45', apiPaths.admin('/system-admins'), input),
  setSystemAdminStatus: (id, targetStatus) =>
    http.patch<SystemAdminRow>('EP-03-46', apiPaths.admin(`/system-admins/${id}/status`), { targetStatus }),
  unlockSystemAdminLogin: (id) => http.post<SystemAdminRow>('EP-03-47', apiPaths.admin(`/system-admins/${id}/unlock-login`)),
  resetSystemAdminPassword: (id) => http.post<MailResult>('EP-03-48', apiPaths.admin(`/system-admins/${id}/reset-password`)),
};
