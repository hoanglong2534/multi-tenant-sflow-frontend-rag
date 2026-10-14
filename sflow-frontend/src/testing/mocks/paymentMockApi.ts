/**
 * Bộ điều hợp MOCK của cổng thanh toán công khai — cùng giao diện PaymentApi, cùng hành vi 07 §7.8 (EP-03-53 → 55):
 * không phiên, chỉ tin chữ ký liên kết · sai chữ ký, quá hạn, không có hoá đơn → CÙNG 404 MSG-32 (không lộ hoá đơn có
 * tồn tại) · hoá đơn huỷ → 422 MSG-68 · gọi dồn dập → 429 MSG-17. Địa chỉ cổng trả về là trang cổng giả
 * `/dev/mock-gateway` (chỉ có khi chạy dev), không phải VNPay sandbox.
 */
import type { PaymentApi } from '@/features/platform/api/paymentApi';
import type { PaymentResultKind } from '@/features/platform/types/invoice';
import type { EndpointCode } from '@/lib/api/envelope';
import viPlatform from '@/locales/vi/a_platform.json';
import type { InvoiceStatus } from '@/types/enums';

import {
  PAYMENT_TIMEOUT_MINUTES,
  canStartPayment,
  flushGatewayQueue,
  gatewaySignature,
  isValidLink,
  nextTxnRef,
  subscriptionOf,
  tenantOfInvoice,
  transactionsOf,
} from './billing';
import { getDb, saveDb } from './db';
import { delay, enforceRateLimit, fail } from './mockServer';
import type { MockInvoice } from './model';

const MINUTE_MS = 60_000;
/** Trang cổng giả — đăng ký ở routes/devRoutes.tsx, chỉ có khi chạy `npm run dev`. */
export const MOCK_GATEWAY_PATH = '/dev/mock-gateway';
const INVOICE_STATUS_LABELS = viPlatform.invoiceStatus as Record<InvoiceStatus, string>;

/** Tìm hoá đơn theo số và kiểm chữ ký liên kết; sai gì cũng là 404 MSG-32 giống hệt nhau (02 SCR-19 mục f). */
function signedInvoice(endpoint: EndpointCode, invoiceNo: string, exp: number, sig: string): MockInvoice {
  const invoice = getDb().master.invoices.find((item) => item.invoiceNo === invoiceNo);
  if (!invoice || !isValidLink(invoiceNo, exp, sig)) {
    fail(endpoint, 404, 'MSG-32');
  }
  return invoice;
}

/** Hoá đơn ở trạng thái không thanh toán tiếp được → 409 MSG-34. */
function failWrongStatus(endpoint: EndpointCode, invoice: MockInvoice): never {
  fail(endpoint, 409, 'MSG-34', { params: { doiTuong: 'Hoá đơn', ten: invoice.invoiceNo, trangThai: INVOICE_STATUS_LABELS[invoice.status] } });
}

/** Bộ điều hợp mock của cổng thanh toán. */
export const paymentMockApi: PaymentApi = {
  async getPublicInvoice(invoiceNo, { exp, sig }) {
    await delay();
    const master = getDb().master;
    flushGatewayQueue(master);
    const invoice = signedInvoice('EP-03-53', invoiceNo, exp, sig);
    if (invoice.status === 'CANCELLED') fail('EP-03-53', 422, 'MSG-68');
    const subscription = subscriptionOf(master, invoice);
    const pkg = master.packages.find((item) => item.id === subscription.packageId);
    saveDb();
    return {
      invoiceNo: invoice.invoiceNo,
      tenantName: tenantOfInvoice(master, invoice).name,
      packageName: pkg?.packageName ?? '',
      durationMonths: pkg?.durationMonths ?? 0,
      periodStart: subscription.startDate,
      periodEnd: subscription.endDate,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      amount: invoice.amount,
      status: invoice.status,
      payable: canStartPayment(master, invoice),
      paidAt: invoice.paidAt,
    };
  },

  async startPayment(invoiceNo, { exp, sig, bankCode }) {
    await delay();
    enforceRateLimit('EP-03-54', 'payment');
    const master = getDb().master;
    flushGatewayQueue(master);
    const invoice = signedInvoice('EP-03-54', invoiceNo, exp, sig);
    if (invoice.status === 'CANCELLED') fail('EP-03-54', 422, 'MSG-68');
    if (!canStartPayment(master, invoice)) failWrongStatus('EP-03-54', invoice);

    // Người bỏ dở ở trang cổng: giao dịch cũ quá hạn đóng thành FAILED trong cùng lượt ghi (02 UC-A05 E5)
    transactionsOf(master, invoice.id)
      .filter((txn) => txn.status === 'INITIATED')
      .forEach((txn) => {
        txn.status = 'FAILED';
      });

    const now = Date.now();
    const txnRef = nextTxnRef(master, now);
    master.seq.paymentTransaction += 1;
    master.paymentTransactions.push({
      id: master.seq.paymentTransaction,
      invoiceId: invoice.id,
      txnRef,
      gatewayTxnNo: null,
      amount: invoice.amount,
      bankCode: bankCode ?? null,
      responseCode: null,
      status: 'INITIATED',
      rawResponse: null,
      payDate: null,
      createdAt: new Date(now).toISOString(),
    });
    invoice.status = 'PROCESSING';
    saveDb();

    const params = new URLSearchParams({
      vnp_TxnRef: txnRef,
      // Cổng nhận số tiền nhân 100 (07 EP-03-54)
      vnp_Amount: String(invoice.amount * 100),
      vnp_OrderInfo: `Thanh toan hoa don ${invoice.invoiceNo}`,
      // Địa chỉ quay về mang theo chữ ký liên kết để SCR-20 cho *Thử lại* và *Tải hoá đơn* (nợ thiết kế, 07 EP-03-54)
      vnp_ReturnUrl: `${window.location.origin}/pay/${invoice.invoiceNo}/result?exp=${exp}&sig=${sig}`,
      vnp_ExpireDate: new Date(now + PAYMENT_TIMEOUT_MINUTES * MINUTE_MS).toISOString(),
    });
    if (bankCode) params.set('vnp_BankCode', bankCode);
    return `${MOCK_GATEWAY_PATH}?${params.toString()}`;
  },

  async getPaymentReturn(gatewayParams) {
    await delay();
    const master = getDb().master;
    flushGatewayQueue(master);
    saveDb();
    const params = Object.fromEntries(gatewayParams.entries());
    // Chỉ kiểm chữ ký để chống giả rồi ĐỌC trạng thái đã ghi — tuyệt đối không ghi sổ theo tham số này (07 EP-03-55)
    const txn = master.paymentTransactions.find((item) => item.txnRef === params.vnp_TxnRef);
    const invoice = txn ? master.invoices.find((item) => item.id === txn.invoiceId) : undefined;
    if (!txn || !invoice || params.vnp_SecureHash !== gatewaySignature(params)) {
      fail('EP-03-55', 404, 'MSG-32');
    }
    const tenant = tenantOfInvoice(master, invoice);
    let result: PaymentResultKind = 'PENDING';
    if (invoice.status === 'PAID') result = 'SUCCESS';
    else if (txn.status === 'FAILED') result = 'FAILED';
    return {
      result,
      invoiceNo: invoice.invoiceNo,
      responseCode: txn.responseCode,
      newExpireDate: result === 'SUCCESS' ? tenant.expireDate : null,
      amount: txn.amount,
      gatewayTxnNo: txn.gatewayTxnNo,
      payDate: txn.payDate,
      tenantCode: tenant.code,
    };
  },
};
