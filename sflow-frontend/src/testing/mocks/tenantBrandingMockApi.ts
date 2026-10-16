/** Bộ điều hợp MOCK của cổng nhận diện màn đăng nhập. Không có trạng thái doanh nghiệp trong phản hồi. */
import type { TenantBrandingApi } from '@/features/auth/api/tenantBrandingApi';

import { resolveLogoUrl } from './imageStore';
import { delay, fail } from './mockServer';
import { masterTenantOf, tenantDbOf, tenantDisplayName } from './tenantContext';

const NOT_READY = ['PENDING', 'PROVISIONING', 'PROVISION_FAILED'];

/** Cổng nhận diện chạy trên dữ liệu mock. */
export const tenantBrandingMockApi: TenantBrandingApi = {
  async getLoginBranding(tenantCode) {
    await delay();
    const tenant = masterTenantOf(tenantCode);
    const settings = tenantDbOf(tenantCode)?.settings;
    if (!tenant || !settings || NOT_READY.includes(tenant.status)) fail('EP-04-08', 404, 'MSG-32');
    return {
      tenantCode: tenant.code,
      // display_name rỗng thì dùng tenant_name
      displayName: tenantDisplayName(tenant),
      logoUrl: resolveLogoUrl(tenant.code, settings.logoUrl),
      primaryColor: settings.primaryColor,
      defaultLanguage: settings.defaultLanguage,
    };
  },
};
