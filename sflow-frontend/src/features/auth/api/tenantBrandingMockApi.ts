/** Bộ điều hợp MOCK của cổng nhận diện — EP-04-08. Không có trạng thái tenant trong phản hồi (BR-11). */
import { delay, fail } from '@/testing/mocks/mockServer';
import { masterTenantOf, tenantDbOf, tenantDisplayName } from '@/testing/mocks/tenantContext';

import type { TenantBrandingApi } from './tenantBrandingApi';

const NOT_READY = ['PENDING', 'PROVISIONING', 'PROVISION_FAILED'];

export const tenantBrandingMockApi: TenantBrandingApi = {
  async getLoginBranding(tenantCode) {
    await delay();
    const tenant = masterTenantOf(tenantCode);
    const settings = tenantDbOf(tenantCode)?.settings;
    if (!tenant || !settings || NOT_READY.includes(tenant.status)) fail('EP-04-08', 404, 'MSG-32');
    return {
      tenantCode: tenant.code,
      // display_name rỗng thì dùng tenant_name (07 EP-04-08)
      displayName: tenantDisplayName(tenant),
      logoUrl: settings.logoUrl,
      primaryColor: settings.primaryColor,
      defaultLanguage: settings.defaultLanguage,
    };
  },
};
