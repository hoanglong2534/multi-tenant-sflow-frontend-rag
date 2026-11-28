/**
 * Bộ điều hợp MOCK của cổng hợp đồng và hoá đơn phía quản trị doanh nghiệp — cùng giao diện TenantBillingApi, cùng hành
 * vi máy chủ thật: chỉ đọc Master, LỌC CỨNG theo doanh nghiệp trong mã đăng nhập — không có tham số doanh nghiệp nào để đổi;
 * không trả ghi chú nội bộ của kỳ, không trả nguyên văn phản hồi cổng. Người không giữ vai trò Quản trị doanh nghiệp → 403.
 */
import type { TenantBillingApi } from '@/features/platform/api/tenantBillingApi';
import type { TenantSubscription } from '@/features/platform/types/invoice';
import type { EndpointCode } from '@/lib/api/envelope';

import { canStartPayment, paymentLinkOf, toInvoiceBrief } from './billing';
import { getDb } from './db';
import { requireTenantAdmin } from './guard';
import { delay, fail } from './mockServer';
import type { MockTenant } from './model';
import { paginate } from './query';
import { packageOf, tenantSession } from './tenantContext';

/** Kiểm phiên tenant và vai trò Quản trị doanh nghiệp; trả tenant của phiên. */
function billingTenant(endpoint: EndpointCode): MockTenant {
  const { tenant, db, user } = tenantSession(endpoint);
  requireTenantAdmin(endpoint, db, user);
  return tenant;
}

/** Hoá đơn của chính tenant, mới nhất trước. */
function invoicesOf(tenant: MockTenant) {
  return getDb()
    .master.invoices.filter((invoice) => invoice.tenantId === tenant.id)
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.id - a.id);
}

/** Bộ điều hợp mock của cổng hoá đơn phía tenant. */
export const tenantBillingMockApi: TenantBillingApi = {
  async getOverview() {
    await delay();
    const tenant = billingTenant('EP-03-50');
    const unpaidCount = invoicesOf(tenant).filter((invoice) => ['PENDING', 'PROCESSING', 'FAILED'].includes(invoice.status)).length;
    return { packageName: packageOf(tenant).packageName, expireDate: tenant.expireDate, unpaidCount };
  },

  async listSubscriptions() {
    await delay();
    const tenant = billingTenant('EP-03-50');
    const master = getDb().master;
    const rows = master.subscriptions.filter((item) => item.tenantId === tenant.id);
    const byCreation = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
    const numberOf = new Map(byCreation.map((row, index) => [row.id, index + 1]));
    return rows
      .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.id - a.id)
      .map(
        (row): TenantSubscription => ({
          id: row.id,
          no: numberOf.get(row.id) ?? 0,
          packageName: master.packages.find((item) => item.id === row.packageId)?.packageName ?? '',
          startDate: row.startDate,
          endDate: row.endDate,
          price: row.price,
          status: row.status,
        }),
      );
  },

  async listInvoices({ status, page, size }) {
    await delay();
    const tenant = billingTenant('EP-03-51');
    const master = getDb().master;
    const rows = invoicesOf(tenant)
      .filter((invoice) => !status?.length || status.includes(invoice.status))
      .map((invoice) => toInvoiceBrief(master, invoice));
    return paginate('EP-03-51', rows, { page, size }, {}, null);
  },

  async getInvoice(invoiceNo) {
    await delay();
    const tenant = billingTenant('EP-03-52');
    const master = getDb().master;
    // Số hoá đơn của doanh nghiệp khác trả cùng lỗi với số không tồn tại — không lộ dữ liệu ngoài vùng
    const invoice = master.invoices.find((item) => item.invoiceNo === invoiceNo && item.tenantId === tenant.id);
    if (!invoice) fail('EP-03-52', 404, 'MSG-32');
    const paymentUrl = canStartPayment(master, invoice) ? paymentLinkOf(invoice).url : null;
    return { ...toInvoiceBrief(master, invoice), paymentUrl };
  },
};
