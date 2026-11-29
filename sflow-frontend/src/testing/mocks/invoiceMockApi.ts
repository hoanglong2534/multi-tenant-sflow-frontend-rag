/**
 * Bộ điều hợp MOCK của cổng hoá đơn phía quản trị nền tảng — cùng giao diện InvoiceApi, cùng hành vi máy chủ thật:
 * mỗi kỳ hợp đồng tối đa một hoá đơn chưa huỷ (422) · thao tác sai trạng thái → 409 · dịch vụ thư lỗi khi lập hoá đơn →
 * vẫn lập, `mailSent: false` · đánh dấu đã thu đẩy hạn sử dụng như khi cổng báo thanh toán thành công.
 * Phần bổ sung giao diện cần: khối `summary` cho 4 thẻ, bộ lọc `overdueOnly`, `mailTo` trong kết quả gửi thư.
 */
import type { InvoiceApi } from '@/features/platform/api/invoiceApi';
import type { InvoiceDetail, InvoiceListItem, InvoiceListQuery, InvoiceSummary } from '@/features/platform/types/invoice';
import type { EndpointCode } from '@/lib/api/envelope';
import viPlatform from '@/locales/vi/a_platform.json';
import type { InvoiceStatus, PlatformAuditAction } from '@/types/enums';

import { recordPlatformAudit } from './audit';
import {
  isOverdue,
  isStaleProcessing,
  markInvoicePaid,
  nextInvoiceNo,
  paymentLinkOf,
  sendInvoiceMail,
  tenantOfInvoice,
  toInvoiceBrief,
  transactionsOf,
} from './billing';
import { toXlsxFile } from './xlsx';
import { getDb, saveDb } from './db';
import { delay, fail, today } from './mockServer';
import type { MasterDb, MockInvoice, MockSystemAdmin } from './model';
import { requireSystemAdmin } from './platformContext';
import { matchesQuery, paginate } from './query';

const DAY_MS = 86_400_000;
/** Hạn thanh toán mặc định: ngày lập + 15 ngày. */
const DEFAULT_DUE_DAYS = 15;
/** Khoảng ngày lập tối đa của bộ lọc, số ngày (24 tháng). */
const MAX_RANGE_DAYS = 731;
const NOTE_MIN = 5;
const NOTE_MAX = 500;
const INVOICE_STATUS_LABELS = viPlatform.invoiceStatus as Record<InvoiceStatus, string>;
const CSV_HEADER = ['Số hoá đơn', 'Doanh nghiệp', 'Kỳ từ', 'Kỳ đến', 'Số tiền (VND)', 'Ngày lập', 'Hạn thanh toán', 'Trạng thái', 'Mốc thanh toán'];
/** Trạng thái còn thao tác gửi thư, huỷ được. */
const OPEN_STATUSES: readonly InvoiceStatus[] = ['PENDING', 'FAILED'];
/** Trạng thái đánh dấu đã thu thủ công được — gồm cả đang xử lý, phòng khi cổng không gọi ngược. */
const MARKABLE_STATUSES: readonly InvoiceStatus[] = ['PENDING', 'PROCESSING', 'FAILED'];

/** Cộng `days` ngày vào một ngày `yyyy-MM-dd`. */
function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Báo lỗi ở một ô của biểu mẫu → 400. */
function failField(endpoint: EndpointCode, key: string): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
}

/** Hoá đơn ở trạng thái không cho thao tác → 409. */
function failWrongStatus(endpoint: EndpointCode, invoice: MockInvoice): never {
  fail(endpoint, 409, 'MSG-34', { params: { doiTuong: 'Hoá đơn', ten: invoice.invoiceNo, trangThai: INVOICE_STATUS_LABELS[invoice.status] } });
}

/** Tìm hoá đơn theo khoá; không có → 404. */
function invoiceById(endpoint: EndpointCode, id: number): MockInvoice {
  const found = getDb().master.invoices.find((invoice) => invoice.id === id);
  if (!found) {
    fail(endpoint, 404, 'MSG-32');
  }
  return found;
}

/** Đổi một hoá đơn thành dòng của danh sách phạm vi nền tảng. */
function toListItem(master: MasterDb, invoice: MockInvoice): InvoiceListItem {
  const tenant = tenantOfInvoice(master, invoice);
  return { ...toInvoiceBrief(master, invoice), tenant: { id: tenant.id, tenantCode: tenant.code, tenantName: tenant.name } };
}

/** Kiểm khoảng ngày lập của bộ lọc: ngày đầu không sau ngày cuối, không quá 24 tháng. */
function checkRange(endpoint: EndpointCode, from: string | undefined, to: string | undefined): void {
  if (!from || !to) return;
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS;
  if (Number.isNaN(days) || days < 0 || days > MAX_RANGE_DAYS) failField(endpoint, 'issueTo');
}

/** Lọc hoá đơn theo bộ lọc của danh sách hoá đơn. */
function filterInvoices(endpoint: EndpointCode, master: MasterDb, filter: InvoiceListQuery): MockInvoice[] {
  const { status, tenantId, issueFrom, issueTo, q, overdueOnly } = filter;
  checkRange(endpoint, issueFrom, issueTo);
  return master.invoices.filter((invoice) => {
    const tenant = tenantOfInvoice(master, invoice);
    if (status?.length && !status.includes(invoice.status)) return false;
    if (tenantId !== undefined && invoice.tenantId !== tenantId) return false;
    if (issueFrom && invoice.issueDate < issueFrom) return false;
    if (issueTo && invoice.issueDate > issueTo) return false;
    if (overdueOnly && !isOverdue(invoice)) return false;
    return matchesQuery(q, invoice.invoiceNo, tenant.name, tenant.code);
  });
}

/** Số tổng hợp cho 4 thẻ của danh sách hoá đơn, tính trên đúng các hoá đơn đã lọc. */
function summarize(rows: MockInvoice[]): InvoiceSummary {
  const unpaid = rows.filter((invoice) => invoice.status === 'PENDING' || invoice.status === 'PROCESSING' || invoice.status === 'FAILED');
  return {
    paidAmount: rows.filter((invoice) => invoice.status === 'PAID').reduce((sum, invoice) => sum + invoice.amount, 0),
    unpaidAmount: unpaid.reduce((sum, invoice) => sum + invoice.amount, 0),
    overdueCount: rows.filter((invoice) => isOverdue(invoice)).length,
    failedCount: rows.filter((invoice) => invoice.status === 'FAILED').length,
  };
}

/** Ghi nhật ký nền tảng cho một thao tác trên hoá đơn. */
function audit(admin: MockSystemAdmin, action: PlatformAuditAction, invoice: MockInvoice, detail: string | null = null): void {
  recordPlatformAudit(getDb().master, {
    actorAdminId: admin.id,
    tenantId: invoice.tenantId,
    action,
    targetType: 'INVOICE',
    targetId: invoice.invoiceNo,
    detail,
  });
}

/** Ghi chú hoặc lý do bắt buộc 5–500 ký tự. */
function requireText(endpoint: EndpointCode, key: string, value: string | undefined): string {
  const text = value?.trim() ?? '';
  if (text.length < NOTE_MIN || text.length > NOTE_MAX) failField(endpoint, key);
  return text;
}

/** Bộ điều hợp mock của cổng hoá đơn. */
export const invoiceMockApi: InvoiceApi = {
  async listInvoices({ page, size, sort, ...filter }) {
    await delay();
    requireSystemAdmin('EP-03-24');
    const master = getDb().master;
    const rows = filterInvoices('EP-03-24', master, filter);
    // Mặc định hoá đơn quá hạn lên đầu, rồi theo ngày lập mới nhất
    if (!sort?.length) {
      rows.sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || b.issueDate.localeCompare(a.issueDate) || b.id - a.id);
    }
    const items = rows.map((invoice) => toListItem(master, invoice));
    const getters = {
      issueDate: (row: InvoiceListItem) => row.issueDate,
      dueDate: (row: InvoiceListItem) => row.dueDate,
      amount: (row: InvoiceListItem) => row.amount,
    };
    const result = paginate('EP-03-24', items, { page, size, sort }, getters, null);
    return { ...result, summary: summarize(rows) };
  },

  async createInvoice(input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-25');
    const master = getDb().master;
    const subscription = master.subscriptions.find((item) => item.id === input.subscriptionId);
    if (!subscription) fail('EP-03-25', 404, 'MSG-32');
    const existing = master.invoices.find((invoice) => invoice.subscriptionId === subscription.id && invoice.status !== 'CANCELLED');
    if (existing) {
      fail('EP-03-25', 422, 'MSG-67', {
        params: { soHoaDon: existing.invoiceNo, trangThai: INVOICE_STATUS_LABELS[existing.status] },
        reference: String(existing.id),
      });
    }
    const issueDate = input.issueDate ?? today();
    const dueDate = input.dueDate ?? addDays(issueDate, DEFAULT_DUE_DAYS);
    const amount = Math.round(input.amount ?? subscription.price);
    if (issueDate > today()) failField('EP-03-25', 'issueDate');
    if (dueDate <= issueDate) failField('EP-03-25', 'dueDate');
    if (amount < 0) failField('EP-03-25', 'amount');

    master.seq.invoice += 1;
    const invoice: MockInvoice = {
      id: master.seq.invoice,
      invoiceNo: nextInvoiceNo(master, issueDate),
      tenantId: subscription.tenantId,
      subscriptionId: subscription.id,
      amount,
      issueDate,
      dueDate,
      status: 'PENDING',
      paidAt: null,
      createdAt: new Date().toISOString(),
    };
    master.invoices.push(invoice);
    audit(admin, 'INVOICE_CREATE', invoice);
    const mailSent = sendInvoiceMail(master, invoice);
    saveDb();
    const mailTo = tenantOfInvoice(master, invoice).adminEmail;
    return { id: invoice.id, invoiceNo: invoice.invoiceNo, status: invoice.status, mailSent, mailTo };
  },

  async exportInvoices({ page: _page, size: _size, ...filter }) {
    await delay();
    requireSystemAdmin('EP-03-26');
    const master = getDb().master;
    const rows = filterInvoices('EP-03-26', master, filter).map((invoice) => {
      const item = toListItem(master, invoice);
      return [
        item.invoiceNo,
        item.tenant.tenantName,
        item.period.startDate,
        item.period.endDate,
        item.amount,
        item.issueDate,
        item.dueDate,
        INVOICE_STATUS_LABELS[item.status],
        item.paidAt,
      ];
    });
    return toXlsxFile([{ name: 'Hoá đơn', header: CSV_HEADER, rows }], `hoa-don-${today()}.xlsx`);
  },

  async getInvoice(id) {
    await delay();
    requireSystemAdmin('EP-03-27');
    const master = getDb().master;
    const invoice = invoiceById('EP-03-27', id);
    const tenant = tenantOfInvoice(master, invoice);
    const detail: InvoiceDetail = {
      ...toListItem(master, invoice),
      taxCode: tenant.taxCode,
      transactions: transactionsOf(master, invoice.id).map((txn) => ({
        txnRef: txn.txnRef,
        gatewayTxnNo: txn.gatewayTxnNo,
        amount: txn.amount,
        bankCode: txn.bankCode,
        responseCode: txn.responseCode,
        status: txn.status,
        payDate: txn.payDate,
        createdAt: txn.createdAt,
        rawResponse: txn.rawResponse,
      })),
    };
    return detail;
  },

  async resendInvoiceMail(id) {
    await delay();
    requireSystemAdmin('EP-03-28');
    const master = getDb().master;
    const invoice = invoiceById('EP-03-28', id);
    if (!OPEN_STATUSES.includes(invoice.status)) failWrongStatus('EP-03-28', invoice);
    // Ở đây gửi thư LÀ thao tác, nên thư lỗi là lỗi
    if (!sendInvoiceMail(master, invoice)) fail('EP-03-28', 503, 'MSG-52');
    saveDb();
    return { mailTo: tenantOfInvoice(master, invoice).adminEmail };
  },

  async cancelInvoice(id, reason) {
    await delay();
    const admin = requireSystemAdmin('EP-03-29');
    const master = getDb().master;
    const invoice = invoiceById('EP-03-29', id);
    const text = requireText('EP-03-29', 'reason', reason);
    // Đang xử lý mà lần thử gần nhất đã quá thời hạn giao dịch (khách bỏ dở ở cổng) thì huỷ được, như máy chủ thật
    const cancellable = OPEN_STATUSES.includes(invoice.status) || isStaleProcessing(master, invoice);
    if (!cancellable) failWrongStatus('EP-03-29', invoice);
    invoice.status = 'CANCELLED';
    // Chưa có loại thao tác riêng cho huỷ hoá đơn — mock ghi `INVOICE_CANCEL` để giữ lý do
    audit(admin, 'INVOICE_CANCEL', invoice, text);
    saveDb();
  },

  async markInvoicePaid(id, input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-30');
    const master = getDb().master;
    const invoice = invoiceById('EP-03-30', id);
    const note = requireText('EP-03-30', 'note', input.note);
    if (!MARKABLE_STATUSES.includes(invoice.status)) failWrongStatus('EP-03-30', invoice);

    // Giao dịch nghi vấn hoặc đang chờ của hoá đơn được chốt thành công cùng lúc
    const openTxns = transactionsOf(master, invoice.id).filter((txn) => txn.status === 'SUSPICIOUS' || txn.status === 'INITIATED');
    const target = input.txnRef ? openTxns.find((txn) => txn.txnRef === input.txnRef) : openTxns[0];
    if (target) target.status = 'SUCCESS';
    const newExpireDate = markInvoicePaid(master, invoice);
    audit(admin, 'PAYMENT_RECONCILE', invoice, note);
    saveDb();
    // Mock không có cổng thật để hỏi lại giao dịch
    return { paidAt: invoice.paidAt ?? new Date().toISOString(), newExpireDate, gatewayCheck: input.txnRef ? 'UNAVAILABLE' : 'SKIPPED' };
  },

  async getPaymentLink(id) {
    await delay();
    requireSystemAdmin('EP-03-31');
    const invoice = invoiceById('EP-03-31', id);
    if (!OPEN_STATUSES.includes(invoice.status)) failWrongStatus('EP-03-31', invoice);
    return { url: paymentLinkOf(invoice).url };
  },
};
