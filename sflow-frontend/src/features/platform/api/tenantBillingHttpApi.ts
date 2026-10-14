/** Bộ điều hợp HTTP của cổng hoá đơn phía tenant — 07 §7.7 (EP-03-50 → 52). */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { InvoiceBrief, TenantBillingOverview, TenantInvoiceDetail, TenantSubscription } from '../types/invoice';

import type { TenantBillingApi } from './tenantBillingApi';

/** Bộ điều hợp HTTP của cổng hoá đơn phía tenant — gọi máy chủ thật. */
export const tenantBillingHttpApi: TenantBillingApi = {
  async getOverview() {
    // `07` chưa có điểm cuối riêng cho đầu trang SCR-66 → EP-03-50 trả kèm trong `meta` (nợ 07 EP-03-50)
    const page = await http.getPage<TenantSubscription>('EP-03-50', apiPaths.tenant('/billing/subscriptions'), {
      params: toPageParams({ page: 0, size: 1 }),
    });
    return (page.meta as unknown as { overview: TenantBillingOverview }).overview;
  },
  async listSubscriptions() {
    const page = await http.getPage<TenantSubscription>('EP-03-50', apiPaths.tenant('/billing/subscriptions'), {
      params: toPageParams({ page: 0, size: 100 }),
    });
    return page.items;
  },
  listInvoices: ({ status, ...page }) =>
    http.getPage<InvoiceBrief>('EP-03-51', apiPaths.tenant('/billing/invoices'), { params: toPageParams(page, { status }) }),
  getInvoice: (invoiceNo) =>
    http.get<TenantInvoiceDetail>('EP-03-52', apiPaths.tenant(`/billing/invoices/${encodeURIComponent(invoiceNo)}`)),
};
