/** Bộ điều hợp HTTP của cổng xác thực: gọi các điểm cuối đăng nhập và mật khẩu của hai khu. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { AuthTarget, PlatformLoginResponse, TenantLoginResponse, VerifyResetTokenResponse } from '../types/auth';

import type { AuthApi } from './authApi';

/** Nhóm nền tảng `/api/admin/auth/*` hay nhóm trước đăng nhập `/api/t/{code}/auth/*` */
function authPath(target: AuthTarget, path: string): string {
  return target.scope === 'PLATFORM' ? apiPaths.admin(`/auth${path}`) : apiPaths.tenantAuth(target.tenantCode, path);
}

/** Cổng xác thực gọi API thật. */
export const authHttpApi: AuthApi = {
  loginPlatform: (body) => http.post<PlatformLoginResponse>('EP-04-01', apiPaths.admin('/auth/login'), body),
  loginTenant: (tenantCode, body) =>
    http.post<TenantLoginResponse>('EP-04-09', apiPaths.tenantAuth(tenantCode, '/login'), body),
  async requestPasswordReset(target, body) {
    await http.post<unknown>(target.scope === 'PLATFORM' ? 'EP-04-03' : 'EP-04-11', authPath(target, '/forgot-password'), body);
  },
  verifyResetToken: (target, body) =>
    http.post<VerifyResetTokenResponse>(
      target.scope === 'PLATFORM' ? 'EP-04-04' : 'EP-04-12',
      authPath(target, '/reset-password/verify'),
      body,
    ),
  async resetPassword(target, body) {
    await http.post<unknown>(target.scope === 'PLATFORM' ? 'EP-04-05' : 'EP-04-13', authPath(target, '/reset-password'), body);
  },
  async changePassword(scope, body) {
    if (scope === 'PLATFORM') await http.post<unknown>('EP-04-06', apiPaths.admin('/auth/change-password'), body);
    else await http.post<unknown>('EP-04-14', apiPaths.tenant('/auth/change-password'), body);
  },
};
