/**
 * Bộ điều hợp MOCK của báo cáo nền tảng — cùng giao diện PlatformReportApi, tính tại chỗ từ dữ liệu Master: doanh nghiệp,
 * kỳ hợp đồng, hoá đơn, mức sử dụng. Doanh thu chỉ cộng hoá đơn đã thu; bốn danh sách cảnh báo luôn tính theo hiện tại.
 * Xuất tệp trả CSV nhiều khối thay cho xlsx nhiều trang tính.
 */
import type { PlatformReportApi } from '@/features/report/api/platformReportApi';
import type {
  ExpiringAlert,
  OverQuotaAlert,
  PackageOption,
  PlatformDashboard,
  RevenueQuery,
  RevenueReport,
  TenantRef,
  UnpaidInvoiceRow,
} from '@/features/report/types/platformReport';
import { TENANT_STATUSES, type InvoiceStatus, type TenantStatus } from '@/types/enums';

import { subscriptionOf } from './billing';
import { getDb } from './db';
import { currentMonth, delay, fail, today } from './mockServer';
import type { MasterDb, MockInvoice, MockTenant } from './model';
import { isExceeded, isNear, MOCK_QUOTA_KEYS, NEAR_PERCENT, requireSystemAdmin, usageRowsOfMonth } from './platformContext';
import {
  addDays,
  dayOfIso,
  daysBetween,
  isDayInRange,
  monthOfIso,
  monthsBetween,
  requireDayRange,
  toSectionedXlsxFile,
} from './reportCommon';
import { LATEST_SCHEMA_VERSION } from './seed/master';

/** Khoảng tối đa của báo cáo doanh thu, tháng — theo tài liệu đặc tả màn. */
const MAX_REPORT_MONTHS = 36;
/** Cửa sổ "sắp hết hạn", ngày. */
const EXPIRING_WINDOW_DAYS = 30;
/** Ba trạng thái hoá đơn còn phải thu. */
const UNPAID_STATUSES: readonly InvoiceStatus[] = ['PENDING', 'PROCESSING', 'FAILED'];
/** Trạng thái chưa khởi tạo xong — chưa có cấu trúc dữ liệu để so phiên bản. */
const NOT_PROVISIONED: readonly TenantStatus[] = ['PENDING', 'PROVISIONING', 'PROVISION_FAILED'];

/** Mã, tên doanh nghiệp. */
function refOf(tenant: MockTenant): TenantRef {
  return { tenantId: tenant.id, tenantCode: tenant.code, tenantName: tenant.name };
}

/** Mọi gói (cả gói ngừng bán) cho ô lọc theo gói. */
function packageOptions(master: MasterDb): PackageOption[] {
  return master.packages.map((pkg) => ({ id: pkg.id, name: pkg.packageName }));
}

/** Hoá đơn còn phải thu. */
function isUnpaid(invoice: MockInvoice): boolean {
  return UNPAID_STATUSES.includes(invoice.status);
}

// ─── Bảng điều khiển ───

/** Số doanh nghiệp theo từng trạng thái, đủ bảy trạng thái. */
function countByStatus(tenants: MockTenant[]): Record<TenantStatus, number> {
  const counts = Object.fromEntries(TENANT_STATUSES.map((status) => [status, 0])) as Record<TenantStatus, number>;
  for (const tenant of tenants) counts[tenant.status] += 1;
  return counts;
}

/** Tổng tiền hoá đơn đã thu có ngày thu trong khoảng. */
function revenueBetween(master: MasterDb, from: string, to: string): number {
  return master.invoices
    .filter((invoice) => invoice.status === 'PAID' && isDayInRange(dayOfIso(invoice.paidAt), from, to))
    .reduce((sum, invoice) => sum + invoice.amount, 0);
}

/** Doanh nghiệp vượt hoặc sắp chạm hạn mức tháng này; vượt trước, rồi phần trăm cao trước. */
function overQuotaAlerts(master: MasterDb): OverQuotaAlert[] {
  const rows = usageRowsOfMonth(currentMonth()).filter((row) => isExceeded(row) || isNear(row));
  rows.sort((a, b) => (b.maxPercent ?? 0) - (a.maxPercent ?? 0));
  return rows.flatMap((row) => {
    const tenant = master.tenants.find((candidate) => candidate.id === row.tenantId);
    if (!tenant) return [];
    const items = MOCK_QUOTA_KEYS.map((key) => ({ key, metric: row.metrics[key] }))
      .filter(({ metric }) => metric.limit !== null && metric.percent !== null && metric.percent >= NEAR_PERCENT)
      .sort((a, b) => (b.metric.percent ?? 0) - (a.metric.percent ?? 0))
      .map(({ key, metric }) => ({ key, used: metric.used, limit: metric.limit ?? 0 }));
    return [{ ...refOf(tenant), level: isExceeded(row) ? 'EXCEEDED' : 'NEAR', items }];
  });
}

/** Doanh nghiệp đang hoạt động hết hạn trong 30 ngày tới, gần hạn trước. */
function expiringAlerts(master: MasterDb): ExpiringAlert[] {
  const now = today();
  const windowEnd = addDays(now, EXPIRING_WINDOW_DAYS);
  return master.tenants
    .filter((tenant) => tenant.status === 'ACTIVE' && tenant.expireDate >= now && tenant.expireDate <= windowEnd)
    .map((tenant) => ({ ...refOf(tenant), expireDate: tenant.expireDate, daysLeft: daysBetween(now, tenant.expireDate) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Tháng tạo doanh nghiệp sớm nhất; `null` khi chưa có doanh nghiệp. */
function firstMonthOf(tenants: MockTenant[]): string | null {
  const months = tenants.map((tenant) => monthOfIso(tenant.createdAt)).sort();
  return months[0] ?? null;
}

// ─── Doanh thu ───

/** Gói của kỳ hợp đồng mà hoá đơn thu tiền. */
function packageIdOfInvoice(master: MasterDb, invoice: MockInvoice): number {
  return subscriptionOf(master, invoice).packageId;
}

/** Tên gói theo khoá. */
function packageNameOf(master: MasterDb, packageId: number): string {
  return master.packages.find((pkg) => pkg.id === packageId)?.packageName ?? `#${packageId}`;
}

/** Hoá đơn đã thu và chưa thu của khoảng, theo bộ lọc gói. */
function revenueInvoices(master: MasterDb, query: RevenueQuery) {
  const matchesPackage = (invoice: MockInvoice) => !query.packageId?.length || query.packageId.includes(packageIdOfInvoice(master, invoice));
  const paid = master.invoices.filter(
    (invoice) => invoice.status === 'PAID' && isDayInRange(dayOfIso(invoice.paidAt), query.from, query.to) && matchesPackage(invoice),
  );
  const unpaid = master.invoices.filter((invoice) => isUnpaid(invoice) && isDayInRange(invoice.issueDate, query.from, query.to) && matchesPackage(invoice));
  return { paid, unpaid };
}

/** Một dòng hoá đơn chưa thu. */
function toUnpaidRow(master: MasterDb, invoice: MockInvoice, now: string): UnpaidInvoiceRow {
  const tenant = master.tenants.find((candidate) => candidate.id === invoice.tenantId);
  return {
    invoiceId: invoice.id,
    invoiceNo: invoice.invoiceNo,
    tenantName: tenant?.name ?? '',
    amount: invoice.amount,
    dueDate: invoice.dueDate,
    overdueDays: Math.max(0, daysBetween(invoice.dueDate, now)),
    status: invoice.status,
  };
}

/** Dựng báo cáo doanh thu (không ghi gì). */
function buildRevenue(master: MasterDb, query: RevenueQuery): RevenueReport {
  const now = today();
  const { paid, unpaid } = revenueInvoices(master, query);
  const byMonth = monthsBetween(query.from.slice(0, 7), query.to.slice(0, 7)).map((month) => {
    const ofMonth = paid.filter((invoice) => monthOfIso(invoice.paidAt ?? '') === month);
    return { month, amount: ofMonth.reduce((sum, invoice) => sum + invoice.amount, 0), count: ofMonth.length };
  });
  const packageTotals = new Map<number, { amount: number; count: number }>();
  for (const invoice of paid) {
    const packageId = packageIdOfInvoice(master, invoice);
    const total = packageTotals.get(packageId) ?? { amount: 0, count: 0 };
    packageTotals.set(packageId, { amount: total.amount + invoice.amount, count: total.count + 1 });
  }
  const byPackage = [...packageTotals.entries()]
    .map(([packageId, total]) => ({ packageId, packageName: packageNameOf(master, packageId), ...total }))
    .sort((a, b) => b.amount - a.amount);
  const shownUnpaid = query.month ? unpaid.filter((invoice) => invoice.issueDate.startsWith(query.month ?? '')) : unpaid;
  const unpaidInvoices = shownUnpaid
    .map((invoice) => toUnpaidRow(master, invoice, now))
    .sort((a, b) => b.overdueDays - a.overdueDays || a.dueDate.localeCompare(b.dueDate));
  return {
    summary: {
      collected: paid.reduce((sum, invoice) => sum + invoice.amount, 0),
      paidCount: paid.length,
      outstanding: unpaid.reduce((sum, invoice) => sum + invoice.amount, 0),
      overdueCount: unpaid.filter((invoice) => invoice.dueDate < now).length,
      invoiceCount: paid.length + unpaid.length,
    },
    byMonth,
    byPackage,
    unpaidInvoices,
    packages: packageOptions(master),
  };
}

/** Bộ điều hợp mock của cổng báo cáo nền tảng. */
export const platformReportMockApi: PlatformReportApi = {
  async getDashboard({ from, to }) {
    await delay();
    requireSystemAdmin('EP-10-01');
    if (from > to) fail('EP-10-01', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'to', message: '' }] });
    const master = getDb().master;
    const tenants = master.tenants;
    const periodDays = daysBetween(from, to) + 1;
    const previousTo = addDays(from, -1);
    const previousFrom = addDays(previousTo, -(periodDays - 1));
    const unpaid = master.invoices.filter(isUnpaid);
    const packageCounts = new Map<number, number>();
    for (const tenant of tenants) packageCounts.set(tenant.packageId, (packageCounts.get(tenant.packageId) ?? 0) + 1);
    const dashboard: PlatformDashboard = {
      firstMonth: firstMonthOf(tenants),
      tenantTotal: tenants.length,
      newInPeriod: tenants.filter((tenant) => isDayInRange(dayOfIso(tenant.createdAt), from, to)).length,
      byStatus: countByStatus(tenants),
      revenue: revenueBetween(master, from, to),
      previousRevenue: revenueBetween(master, previousFrom, previousTo),
      outstanding: { count: unpaid.length, amount: unpaid.reduce((sum, invoice) => sum + invoice.amount, 0) },
      tenantsByPackage: [...packageCounts.entries()]
        .map(([packageId, count]) => ({ packageId, packageName: packageNameOf(master, packageId), count }))
        .sort((a, b) => b.count - a.count),
      alerts: {
        provisionFailed: tenants.filter((tenant) => tenant.status === 'PROVISION_FAILED').map((tenant) => ({ ...refOf(tenant), error: tenant.provisionError })),
        overQuota: overQuotaAlerts(master),
        outdatedSchema: tenants
          .filter((tenant) => !NOT_PROVISIONED.includes(tenant.status) && tenant.status !== 'TERMINATED' && tenant.schemaVersion !== LATEST_SCHEMA_VERSION)
          .map((tenant) => ({ ...refOf(tenant), schemaVersion: tenant.schemaVersion })),
        expiringSoon: expiringAlerts(master),
      },
    };
    return dashboard;
  },

  async getRevenue(query) {
    await delay();
    requireSystemAdmin('EP-10-02');
    requireDayRange('EP-10-02', query.from, query.to, MAX_REPORT_MONTHS);
    return buildRevenue(getDb().master, query);
  },

  async exportRevenue(query) {
    await delay();
    requireSystemAdmin('EP-10-03');
    requireDayRange('EP-10-03', query.from, query.to, MAX_REPORT_MONTHS);
    const master = getDb().master;
    const report = buildRevenue(master, query);
    const { summary } = report;
    return toSectionedXlsxFile(
      [
        {
          title: 'Tổng hợp',
          header: ['Từ ngày', 'Tới ngày', 'Tổng doanh thu (VND)', 'Số hoá đơn đã thu', 'Tổng chưa thu (VND)', 'Số hoá đơn quá hạn'],
          rows: [[query.from, query.to, summary.collected, summary.paidCount, summary.outstanding, summary.overdueCount]],
        },
        { title: 'Theo tháng', header: ['Tháng', 'Doanh thu (VND)', 'Số hoá đơn'], rows: report.byMonth.map((row) => [row.month, row.amount, row.count]) },
        {
          title: 'Hoá đơn chưa thu',
          header: ['Số hoá đơn', 'Doanh nghiệp', 'Số tiền (VND)', 'Hạn thanh toán', 'Số ngày quá hạn'],
          rows: report.unpaidInvoices.map((row) => [row.invoiceNo, row.tenantName, row.amount, row.dueDate, row.overdueDays]),
        },
      ],
      `doanh-thu-${query.from}-${query.to}.xlsx`,
    );
  },
};
