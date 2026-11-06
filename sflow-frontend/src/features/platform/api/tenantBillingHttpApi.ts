/** Bộ điều hợp HTTP của cổng hợp đồng và hoá đơn phía doanh nghiệp. */
import { http, isObject, requireShape } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { InvoiceBrief, TenantBillingOverview, TenantInvoiceDetail, TenantSubscription } from '../types/invoice';

import type { TenantBillingApi } from './tenantBillingApi';

/** Bộ điều hợp HTTP của cổng hoá đơn phía tenant — gọi máy chủ thật. */
export const tenantBillingHttpApi: TenantBillingApi = {
  async getOverview() {
    // Tài liệu API chưa có điểm cuối cho phần đầu trang (gói, hạn sử dụng) → lấy kèm trong `meta` của danh sách kỳ
    // hợp đồng; giao diện tự thêm, chờ duyệt (EP-03-50)
    const page = await http.getPage<TenantSubscription>('EP-03-50', apiPaths.tenantDirect('/billing/subscriptions'), {
      params: toPageParams({ page: 0, size: 1 }),
    });
    const overview = (page.meta as unknown as { overview?: TenantBillingOverview }).overview;
    // Máy chủ không trả khối này thì báo lỗi tải ở phần đầu trang — trả `undefined` làm truy vấn hỏng không rõ lý do
    return requireShape('EP-03-50', overview as TenantBillingOverview, isObject);
  },
  async listSubscriptions() {
    const page = await http.getPage<TenantSubscription>('EP-03-50', apiPaths.tenantDirect('/billing/subscriptions'), {
      params: toPageParams({ page: 0, size: 100 }),
    });
    return page.items;
  },
  listInvoices: ({ status, ...page }) =>
    http.getPage<InvoiceBrief>('EP-03-51', apiPaths.tenantDirect('/billing/invoices'), { params: toPageParams(page, { status }) }),
  getInvoice: (invoiceNo) =>
    http.get<TenantInvoiceDetail>('EP-03-52', apiPaths.tenantDirect(`/billing/invoices/${encodeURIComponent(invoiceNo)}`)),
};
