/** Bộ điều hợp HTTP của cổng doanh nghiệp và kỳ hợp đồng. */
import { http, isObject, requireShape } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  CodeAvailability,
  ConnectionTestResult,
  PackageFit,
  ProvisionProgress,
  Subscription,
  TenantCreateResult,
  TenantDetail,
  TenantInfo,
  TenantListItem,
  TenantUsage,
} from '../types/tenant';

import type { TenantApi } from './tenantApi';

/**
 * Chi tiết doanh nghiệp dùng được khi có đủ các khối của năm tab. Máy chủ hiện trả một dòng phẳng thay vì các khối này
 * (EP-03-11) — chặn ở đây để trang báo "Không tải được dữ liệu" thay vì sập.
 */
function isTenantDetail(value: unknown): boolean {
  return (
    isObject(value) &&
    isObject(value.info) &&
    isObject(value.connection) &&
    Array.isArray(value.subscriptions) &&
    Array.isArray(value.invoices) &&
    isObject(value.dataSummary)
  );
}

/** Bộ điều hợp HTTP của cổng tenant — gọi máy chủ thật. */
export const tenantHttpApi: TenantApi = {
  listTenants: ({ status, packageId, expireBefore, createdFrom, createdTo, ...page }) => {
    const packageIds = packageId?.map(String);
    return http.getPage<TenantListItem>('EP-03-08', apiPaths.admin('/tenants'), {
      params: toPageParams(page, { status, packageId: packageIds, expireBefore, createdFrom, createdTo }),
    });
  },
  checkTenantCode: (code) =>
    http.get<CodeAvailability>('EP-03-09', apiPaths.admin('/tenants/code-availability'), { params: { code } }),
  createTenant: (input) => http.post<TenantCreateResult>('EP-03-10', apiPaths.admin('/tenants'), input),
  getTenant: async (id) => {
    const detail = await http.get<TenantDetail>('EP-03-11', apiPaths.admin(`/tenants/${id}`));
    return requireShape('EP-03-11', detail, isTenantDetail);
  },
  updateTenant: (id, input) => http.put<TenantInfo>('EP-03-12', apiPaths.admin(`/tenants/${id}`), input),
  getProvisioning: (id) => http.get<ProvisionProgress>('EP-03-13', apiPaths.admin(`/tenants/${id}/provisioning`)),
  retryProvision: (id) => http.post<ProvisionProgress>('EP-03-14', apiPaths.admin(`/tenants/${id}/retry-provision`)),
  resetProvision: (id, confirmCode) =>
    http.post<ProvisionProgress>('EP-03-15', apiPaths.admin(`/tenants/${id}/reset-provision`), { confirmCode }),
  changeTenantStatus: (id, change) => http.patch<TenantInfo>('EP-03-16', apiPaths.admin(`/tenants/${id}/status`), change),
  async deleteTenantData(id, input) {
    await http.delete<null>('EP-03-17', apiPaths.admin(`/tenants/${id}/data`), input);
  },
  testConnection: (id) => http.post<ConnectionTestResult>('EP-03-18', apiPaths.admin(`/tenants/${id}/connection-test`)),
  getTenantUsage: (id, month) =>
    http.get<TenantUsage>('EP-03-19', apiPaths.admin(`/tenants/${id}/usage`), { params: { month } }),
  // Lịch sử kỳ không dài (vài kỳ mỗi doanh nghiệp) — lấy một lần đủ cỡ trang lớn nhất, giao diện không phân trang
  listSubscriptions: async (id) => {
    const page = await http.getPage<Subscription>('EP-03-20', apiPaths.admin(`/tenants/${id}/subscriptions`), {
      params: toPageParams({ page: 0, size: 100 }),
    });
    return page.items;
  },
  createSubscription: (id, input) =>
    http.post<Subscription>('EP-03-21', apiPaths.admin(`/tenants/${id}/subscriptions`), input),
  checkPackageFit: (id, packageId) =>
    http.get<PackageFit>('EP-03-22', apiPaths.admin(`/tenants/${id}/package-fit`), { params: { packageId } }),
};
