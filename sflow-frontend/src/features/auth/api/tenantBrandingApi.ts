/**
 * CỔNG dịch vụ cấu hình tenant ở phạm vi base: nhận diện màn đăng nhập (EP-04-08, FR-27).
 * Sau đăng nhập, nhận diện đến từ khối `tenant` của EP-04-15. Quản lý `tenant_settings` (SCR-37) thuộc lô MOD-05.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { LoginBrandingResponse } from '../types/auth';

import { tenantBrandingHttpApi } from './tenantBrandingHttpApi';

export interface TenantBrandingApi {
  /** EP-04-08 — không lộ trạng thái tenant (BR-11); mã lạ hoặc tenant chưa sẵn sàng → 404 MSG-32 */
  getLoginBranding(tenantCode: string): Promise<LoginBrandingResponse>;
}

export const tenantBrandingApi = selectAdapter<TenantBrandingApi>(tenantBrandingHttpApi, () =>
  import('@/testing/mocks/tenantBrandingMockApi').then((m) => m.tenantBrandingMockApi),
);
