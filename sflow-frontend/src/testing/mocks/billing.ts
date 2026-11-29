/**
 * Nghiệp vụ hoá đơn và thanh toán dùng chung cho mock: phía quản trị nền tảng, phía doanh nghiệp, trang thanh toán công khai
 * và trang cổng giả `/dev/mock-gateway` (thay lời gọi ngược IPN của cổng thật).
 *
 * Chữ ký ở đây là BĂM GIẢ LẬP (FNV-1a), không phải HMAC thật — máy chủ thật ký HMAC-SHA256 cho liên kết thanh toán và
 * HMAC-SHA512 cho tham số cổng. Giao diện không bao giờ tự tính chữ ký, chỉ chuyển nguyên chuỗi.
 */
import type { InvoiceBrief } from '@/features/platform/types/invoice';

import { recordPlatformAudit } from './audit';
import { MAIL_FAILURE_MARK } from './mail';
import { displayDate, vietnamDateOf } from './mockServer';
import type { MasterDb, MockInvoice, MockPaymentTransaction, MockSubscription, MockTenant, TenantDb } from './model';
import { pushNotification } from './notify';
import { activeAdminIds } from './rbac';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** Thời hạn một giao dịch ở cổng (`vnp_ExpireDate`), phút: quá hạn mà chưa có gọi ngược thì cho thanh toán lại. */
export const PAYMENT_TIMEOUT_MINUTES = 15;
/** Liên kết thanh toán còn hiệu lực tới hạn thanh toán cộng chừng này ngày. */
const LINK_VALID_DAYS = 30;
const MOCK_SECRET = 'sflow-mock-payment-secret';
/** Độ dài phần số thứ tự của số hoá đơn `HD-yyyyMM-nnnn`. */
const INVOICE_SEQ_DIGITS = 4;
/** Độ dài phần số thứ tự cuối của mã giao dịch. */
const TXN_SEQ_DIGITS = 4;
/** Hai hằng số của phép băm FNV-1a 32 bit. */
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** Băm FNV-1a 32 bit ra 8 ký tự hex — chỉ để giả lập chữ ký ở mock, không an toàn. */
function mockHash(text: string): string {
  let hash = FNV_OFFSET;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Ngày `yyyy-MM-dd` (giờ Việt Nam) của một mốc thời gian. */
function dateOf(ms: number): string {
  return vietnamDateOf(ms);
}

// ─── Liên kết thanh toán có chữ ký ─────────────────────────────────────────────────────────

/** Các phần của một liên kết thanh toán. */
interface PaymentLinkParts {
  /** Số hoá đơn trên đường dẫn. */
  invoiceNo: string;
  /** Hạn dùng của liên kết, giây kể từ 1970 (epoch). */
  exp: number;
  /** Chữ ký trên `invoiceNo|exp`. */
  sig: string;
  /** Địa chỉ đầy đủ của trang thanh toán hoá đơn. */
  url: string;
}

/** Chữ ký giả lập của liên kết thanh toán. */
function signLink(invoiceNo: string, exp: number): string {
  return mockHash(`${invoiceNo}|${exp}|${MOCK_SECRET}`);
}

/**
 * Dựng liên kết thanh toán của một hoá đơn: hạn dùng = hạn thanh toán + 30 ngày, nhưng không sớm hơn
 * cuối ngày hôm nay + 30 ngày — liên kết cấp lại luôn còn hạn, dữ liệu mẫu có ngày cố định không "hết hạn" theo lịch thật.
 */
export function paymentLinkOf(invoice: MockInvoice, now = Date.now()): PaymentLinkParts {
  const fromDueDate = Date.parse(`${invoice.dueDate}T23:59:59Z`);
  const fromToday = Date.parse(`${dateOf(now)}T23:59:59Z`);
  const exp = Math.floor((Math.max(fromDueDate, fromToday) + LINK_VALID_DAYS * DAY_MS) / 1000);
  const sig = signLink(invoice.invoiceNo, exp);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const url = `${origin}/pay/${invoice.invoiceNo}?exp=${exp}&sig=${sig}`;
  return { invoiceNo: invoice.invoiceNo, exp, sig, url };
}

/** Liên kết còn hạn và chữ ký khớp. */
export function isValidLink(invoiceNo: string, exp: number, sig: string, now = Date.now()): boolean {
  if (!Number.isFinite(exp) || exp * 1000 < now) return false;
  return signLink(invoiceNo, exp) === sig;
}

// ─── Mã số ─────────────────────────────────────────────────────────────────────────────────────────

/** Số hoá đơn kế tiếp trong tháng của ngày lập, dạng `HD-yyyyMM-nnnn` — duy nhất toàn nền tảng. */
export function nextInvoiceNo(master: MasterDb, issueDate: string): string {
  const prefix = `HD-${issueDate.slice(0, 4)}${issueDate.slice(5, 7)}-`;
  const used = master.invoices
    .filter((invoice) => invoice.invoiceNo.startsWith(prefix))
    .map((invoice) => Number(invoice.invoiceNo.slice(prefix.length)));
  const next = Math.max(0, ...used) + 1;
  return `${prefix}${String(next).padStart(INVOICE_SEQ_DIGITS, '0')}`;
}

/** Mã giao dịch hệ thống mới, duy nhất: `SF` + thời điểm + số thứ tự. */
export function nextTxnRef(master: MasterDb, now = Date.now()): string {
  const stamp = new Date(now).toISOString().replace(/\D/g, '').slice(0, 14);
  return `SF${stamp}${String(master.seq.paymentTransaction + 1).padStart(TXN_SEQ_DIGITS, '0')}`;
}

// ─── Tra cứu ───────────────────────────────────────────────────────────────────────────────────────

/** Các lần thử thanh toán của một hoá đơn, mới nhất trước. */
export function transactionsOf(master: MasterDb, invoiceId: number): MockPaymentTransaction[] {
  return master.paymentTransactions
    .filter((txn) => txn.invoiceId === invoiceId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}

/** Kỳ hợp đồng của hoá đơn. */
export function subscriptionOf(master: MasterDb, invoice: MockInvoice): MockSubscription {
  const found = master.subscriptions.find((item) => item.id === invoice.subscriptionId);
  if (!found) {
    throw new Error(`Dữ liệu mock hỏng: hoá đơn ${invoice.invoiceNo} trỏ tới kỳ hợp đồng ${invoice.subscriptionId} không tồn tại`);
  }
  return found;
}

/** Tenant của hoá đơn. */
export function tenantOfInvoice(master: MasterDb, invoice: MockInvoice): MockTenant {
  const found = master.tenants.find((item) => item.id === invoice.tenantId);
  if (!found) {
    throw new Error(`Dữ liệu mock hỏng: hoá đơn ${invoice.invoiceNo} trỏ tới tenant ${invoice.tenantId} không tồn tại`);
  }
  return found;
}

/** Đổi một hoá đơn thành dạng rút gọn kèm kỳ hợp đồng. Dùng chung cho phạm vi nền tảng và tenant. */
export function toInvoiceBrief(master: MasterDb, invoice: MockInvoice): InvoiceBrief {
  const subscription = subscriptionOf(master, invoice);
  const pkg = master.packages.find((item) => item.id === subscription.packageId);
  return {
    id: invoice.id,
    invoiceNo: invoice.invoiceNo,
    amount: invoice.amount,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    status: invoice.status,
    paidAt: invoice.paidAt,
    retryAt: retryAtOf(master, invoice),
    period: {
      subscriptionId: subscription.id,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      packageName: pkg?.packageName ?? '',
    },
  };
}

/** `true` khi hoá đơn chưa thu đã qua hạn thanh toán. */
export function isOverdue(invoice: MockInvoice, now = Date.now()): boolean {
  const unpaid = invoice.status !== 'PAID' && invoice.status !== 'CANCELLED';
  return unpaid && invoice.dueDate < dateOf(now);
}

/**
 * Hoá đơn có thể bắt đầu một lần thanh toán mới: `PENDING`, `FAILED`, hoặc `PROCESSING` mà giao dịch gần nhất đã quá
 * 15 phút không có kết quả — người bỏ dở ở trang cổng được trả lại.
 */
export function canStartPayment(master: MasterDb, invoice: MockInvoice, now = Date.now()): boolean {
  if (invoice.status === 'PENDING' || invoice.status === 'FAILED') return true;
  if (invoice.status !== 'PROCESSING') return false;
  const latest = transactionsOf(master, invoice.id)[0];
  if (!latest) return true;
  return now - Date.parse(latest.createdAt) > PAYMENT_TIMEOUT_MINUTES * MINUTE_MS;
}

/**
 * Mốc được bắt đầu lần thanh toán mới khi hoá đơn đang chờ kết quả giao dịch: lần thử gần nhất + thời hạn giao dịch,
 * chuỗi ISO 8601. `null` khi hoá đơn không ở trạng thái đang xử lý hoặc chưa có lần thử nào.
 */
export function retryAtOf(master: MasterDb, invoice: MockInvoice): string | null {
  if (invoice.status !== 'PROCESSING') return null;
  const latest = transactionsOf(master, invoice.id)[0];
  if (!latest) return null;
  return new Date(Date.parse(latest.createdAt) + PAYMENT_TIMEOUT_MINUTES * MINUTE_MS).toISOString();
}

/** Hoá đơn đang xử lý mà lần thử gần nhất đã quá thời hạn giao dịch (khách bỏ dở ở cổng) — huỷ hoặc trả lại được. */
export function isStaleProcessing(master: MasterDb, invoice: MockInvoice, now = Date.now()): boolean {
  return invoice.status === 'PROCESSING' && canStartPayment(master, invoice, now);
}

// ─── Ghi sổ ────────────────────────────────────────────────────────────────────────────────────────

/** Gửi thư báo hoá đơn kèm liên kết thanh toán. Địa chỉ quản trị có chữ `loimail` giả lập dịch vụ thư lỗi. */
export function sendInvoiceMail(master: MasterDb, invoice: MockInvoice, now = Date.now()): boolean {
  const tenant = tenantOfInvoice(master, invoice);
  if (tenant.adminEmail.includes(MAIL_FAILURE_MARK)) return false;
  master.mailOutbox.push({
    template: 'MAIL-08',
    to: tenant.adminEmail,
    subject: `Hoá đơn ${invoice.invoiceNo} — ${paymentLinkOf(invoice).url}`,
    sentAt: new Date(now).toISOString(),
  });
  return true;
}

/**
 * Ghi nhận hoá đơn đã thu: hoá đơn `PAID`, đẩy hạn sử dụng tới MAX(hạn hiện tại, ngày kết thúc kỳ gắn hoá đơn), tenant
 * `EXPIRED` → `ACTIVE`; kỳ đã bắt đầu thì có hiệu lực ngay, kể cả đổi sang gói của kỳ.
 * @returns hạn sử dụng mới, dạng `yyyy-MM-dd`.
 */
export function markInvoicePaid(master: MasterDb, invoice: MockInvoice, now = Date.now()): string {
  const tenant = tenantOfInvoice(master, invoice);
  const subscription = subscriptionOf(master, invoice);
  invoice.status = 'PAID';
  invoice.paidAt = new Date(now).toISOString();
  if (subscription.endDate > tenant.expireDate) tenant.expireDate = subscription.endDate;
  if (tenant.status === 'EXPIRED') tenant.status = 'ACTIVE';

  const hasStarted = subscription.startDate <= dateOf(now);
  if (hasStarted && subscription.status === 'PENDING') subscription.status = 'ACTIVE';
  if (hasStarted && subscription.packageId !== tenant.packageId) tenant.packageId = subscription.packageId;
  return tenant.expireDate;
}

// ─── Doanh nghiệp tự kéo thông báo hoá đơn mới ───────────────────────────────────────────────

const VND_FORMAT = new Intl.NumberFormat('vi-VN');

/**
 * Phiên của doanh nghiệp tra Master tìm hoá đơn lập sau lần kéo trước, rồi TỰ ghi thông báo `INVOICE_CREATED` vào vùng
 * dữ liệu của mình cho mọi quản trị doanh nghiệp còn hoạt động. Nền tảng không ghi thẳng vào CSDL của doanh nghiệp.
 */
export function pullInvoiceNotifications(master: MasterDb, tenant: MockTenant, db: TenantDb): void {
  const fresh = master.invoices
    .filter((invoice) => invoice.tenantId === tenant.id && invoice.createdAt > db.invoicesPulledUntil)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (fresh.length === 0) return;
  const adminIds = activeAdminIds(db);
  const admins = db.users.filter((user) => adminIds.includes(user.id));
  for (const invoice of fresh) {
    const subscription = subscriptionOf(master, invoice);
    const pkg = master.packages.find((item) => item.id === subscription.packageId);
    const params = {
      soHoaDon: invoice.invoiceNo,
      ngay: displayDate(invoice.dueDate),
      tenGoi: pkg?.packageName ?? '',
      soTien: VND_FORMAT.format(invoice.amount),
      tuNgay: displayDate(subscription.startDate),
      denNgay: displayDate(subscription.endDate),
    };
    admins.forEach((admin) => {
      pushNotification(db, { userId: admin.id, type: 'INVOICE_CREATED', params, link: '/billing', refCode: invoice.invoiceNo, createdAt: invoice.createdAt });
    });
  }
  db.invoicesPulledUntil = fresh[fresh.length - 1]?.createdAt ?? db.invoicesPulledUntil;
}

// ─── Cổng gọi ngược (IPN) ─────────────────────────────────────────────────────────────────────────

/** Chữ ký giả lập trên các tham số `vnp_*` đã sắp theo tên, bỏ chính `vnp_SecureHash`. */
export function gatewaySignature(params: Record<string, string>): string {
  const signed = Object.keys(params)
    .filter((key) => key.startsWith('vnp_') && key !== 'vnp_SecureHash')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return mockHash(`${signed}|${MOCK_SECRET}`);
}

/** Kết quả một lần cổng gọi ngược, theo khuôn `RspCode` / `Message` của cổng. */
interface IpnResult {
  /** Mã trả cổng: `00` đã ghi nhận, `02` đã xử lý trước đó, `04` lệch tiền, `97` sai chữ ký, `01` không thấy. */
  rspCode: '00' | '01' | '02' | '04' | '97';
  /** Câu trả cổng. */
  message: string;
}

/** Chạy các lần gọi ngược đã tới giờ của cổng giả. Mock không có tiến trình nền nên mọi lượt đọc gọi hàm này trước. */
export function flushGatewayQueue(master: MasterDb, now = Date.now()): void {
  const due = master.gatewayQueue.filter((item) => Date.parse(item.dueAt) <= now);
  if (due.length === 0) return;
  master.gatewayQueue = master.gatewayQueue.filter((item) => Date.parse(item.dueAt) > now);
  due.forEach((item) => applyIpn(master, item.params, now));
}

/** Chuỗi thô lưu vào `raw_response` để quản trị viên nền tảng đối soát ở chi tiết hoá đơn. */
function rawOf(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

/**
 * Xử lý một lần cổng gọi ngược — nguồn quyết định DUY NHẤT của trạng thái thanh toán:
 * sai chữ ký → giao dịch `SUSPICIOUS`, hoá đơn không đổi · đã xử lý → bỏ qua, không gia hạn hai lần · lệch tiền →
 * `SUSPICIOUS`, hoá đơn giữ `PROCESSING` · thành công → `PAID` · thất bại → hoá đơn `FAILED` cho trả lại.
 */
export function applyIpn(master: MasterDb, params: Record<string, string>, now = Date.now()): IpnResult {
  const txn = master.paymentTransactions.find((item) => item.txnRef === params.vnp_TxnRef);
  const invoice = txn ? master.invoices.find((item) => item.id === txn.invoiceId) : undefined;
  if (!txn || !invoice) return { rspCode: '01', message: 'Order not found' };

  if (params.vnp_SecureHash !== gatewaySignature(params)) {
    if (txn.status === 'INITIATED') {
      txn.status = 'SUSPICIOUS';
      txn.rawResponse = rawOf(params);
    }
    // Giao dịch SUSPICIOUS và dòng SECURITY_ALERT là nguồn cảnh báo của quản trị viên nền tảng — không cần ghi thêm
    recordPlatformAudit(master, {
      actorAdminId: null,
      tenantId: invoice.tenantId,
      action: 'SECURITY_ALERT',
      targetType: 'INVOICE',
      targetId: invoice.invoiceNo,
      detail: 'IPN sai chữ ký',
    });
    return { rspCode: '97', message: 'Invalid signature' };
  }
  if (txn.status !== 'INITIATED') return { rspCode: '02', message: 'Order already confirmed' };

  txn.gatewayTxnNo = params.vnp_TransactionNo ?? null;
  txn.bankCode = params.vnp_BankCode ?? txn.bankCode;
  txn.responseCode = params.vnp_ResponseCode ?? null;
  txn.rawResponse = rawOf(params);
  txn.payDate = new Date(now).toISOString();

  // Cổng gửi số tiền nhân 100
  const paidAmount = Number(params.vnp_Amount) / 100;
  if (paidAmount !== invoice.amount) {
    txn.status = 'SUSPICIOUS';
    return { rspCode: '04', message: 'Invalid amount' };
  }
  if (params.vnp_ResponseCode === '00') {
    txn.status = 'SUCCESS';
    markInvoicePaid(master, invoice, now);
    recordPlatformAudit(master, {
      actorAdminId: null,
      tenantId: invoice.tenantId,
      action: 'PAYMENT_RECONCILE',
      targetType: 'INVOICE',
      targetId: invoice.invoiceNo,
      detail: `IPN ${txn.txnRef}`,
    });
    return { rspCode: '00', message: 'Confirm Success' };
  }
  txn.status = 'FAILED';
  invoice.status = 'FAILED';
  return { rspCode: '00', message: 'Confirm Success' };
}
