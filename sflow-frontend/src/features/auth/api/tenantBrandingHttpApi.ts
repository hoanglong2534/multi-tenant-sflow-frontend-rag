/** Bộ điều hợp HTTP của cổng nhận diện — 07 §9.3 EP-04-08. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { LoginBrandingResponse } from '../types/auth';

import type { TenantBrandingApi } from './tenantBrandingApi';

export const tenantBrandingHttpApi: TenantBrandingApi = {
  getLoginBranding: (tenantCode) =>
    http.get<LoginBrandingResponse>('EP-04-08', apiPaths.tenantAuth(tenantCode, '/login-info')),
};
