/** Bộ điều hợp MOCK của cổng nhận diện — EP-04-08. Không có trạng thái tenant trong phản hồi (BR-11). */
import { getDb } from '@/testing/mocks/db';
import { delay, fail } from '@/testing/mocks/mockServer';

import type { TenantBrandingApi } from './tenantBrandingApi';

const NOT_READY = ['PENDING', 'PROVISIONING', 'PROVISION_FAILED'];

export const tenantBrandingMockApi: TenantBrandingApi = {
  async getLoginBranding(tenantCode) {
    await delay();
    const tenant = getDb().tenants.find((t) => t.code === tenantCode);
    if (!tenant || NOT_READY.includes(tenant.status)) fail('EP-04-08', 404, 'MSG-32');
    return {
      tenantCode: tenant.code,
      // display_name rỗng thì dùng tenant_name (07 EP-04-08)
      displayName: tenant.displayName ?? tenant.name,
      logoUrl: tenant.logoUrl,
      primaryColor: tenant.primaryColor,
      defaultLanguage: tenant.defaultLanguage,
    };
  },
};
