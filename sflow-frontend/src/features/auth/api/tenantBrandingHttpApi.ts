/** Bộ điều hợp HTTP của cổng nhận diện màn đăng nhập. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { LoginBrandingResponse } from '../types/auth';

import type { TenantBrandingApi } from './tenantBrandingApi';

/** Cổng nhận diện gọi API thật. */
export const tenantBrandingHttpApi: TenantBrandingApi = {
  getLoginBranding: (tenantCode) =>
    http.get<LoginBrandingResponse>('EP-04-08', apiPaths.tenantAuth(tenantCode, '/login-info')),
};
