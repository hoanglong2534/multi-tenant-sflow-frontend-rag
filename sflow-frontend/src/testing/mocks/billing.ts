/**
 * Nghiệp vụ hoá đơn và thanh toán dùng chung cho mock phạm vi nền tảng (EP-03-24 → 31), phạm vi tenant (EP-03-50 → 52),
 * nhóm thanh toán công khai (EP-03-53 → 55) và trang cổng giả `/dev/mock-gateway` (thay IPN EP-03-56).
 *
 * Chữ ký ở đây là BĂM GIẢ LẬP (FNV-1a), không phải HMAC thật — máy chủ thật ký HMAC-SHA256 cho liên kết thanh toán và
 * HMAC-SHA512 cho tham số cổng (07 §7.8, §7.9). Giao diện không bao giờ tự tính chữ ký, chỉ chuyển nguyên chuỗi.
 */
import type { InvoiceBrief } from '@/features/platform/types/invoice';

import { recordPlatformAudit } from './audit';
import { displayDate } from './mockServer';
import type { MasterDb, MockInvoice, MockPaymentTransaction, MockSubscription, MockTenant, TenantDb } from './model';
import { pushNotification } from './notify';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** Thời hạn một giao dịch ở cổng (`vnp_ExpireDate`, 07 EP-03-54): quá hạn mà chưa có gọi ngược thì cho thanh toán lại. */
export const PAYMENT_TIMEOUT_MINUTES = 15;
/** Liên kết thanh toán còn hiệu lực tới hạn thanh toán cộng chừng này ngày (07 §7.8). */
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

/** Ngày `yyyy-MM-dd` (giờ UTC) của một mốc thời gian. */
function dateOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// ─── Liên kết thanh toán có chữ ký (SCR-19) ─────────────────────────────────────────────────────────

/** Các phần của một liên kết thanh toán. */
export interface PaymentLinkParts {
  /** Số hoá đơn trên đường dẫn. */
  invoiceNo: string;
  /** Hạn dùng của liên kết, giây kể từ 1970 (epoch). */
  exp: number;
  /** Chữ ký trên `invoiceNo|exp`. */
  sig: string;
  /** Địa chỉ đầy đủ của trang SCR-19. */
  url: string;
}

/** Chữ ký giả lập của liên kết thanh toán. */
function signLink(invoiceNo: string, exp: number): string {
  return mockHash(`${invoiceNo}|${exp}|${MOCK_SECRET}`);
}

/** Dựng liên kết thanh toán của một hoá đơn: hạn dùng = hạn thanh toán + 30 ngày (07 §7.8). */
export function paymentLinkOf(invoice: MockInvoice): PaymentLinkParts {
  const exp = Math.floor((Date.parse(`${invoice.dueDate}T23:59:59Z`) + LINK_VALID_DAYS * DAY_MS) / 1000);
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
    period: {
      subscriptionId: subscription.id,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      packageName: pkg?.packageName ?? '',
    },
  };
}

/** Hoá đơn chưa thu đã qua hạn thanh toán (02 SCR-17 mục d). */
export function isOverdue(invoice: MockInvoice, now = Date.now()): boolean {
  const unpaid = invoice.status !== 'PAID' && invoice.status !== 'CANCELLED';
  return unpaid && invoice.dueDate < dateOf(now);
}

/**
 * Hoá đơn có thể bắt đầu một lần thanh toán mới: `PENDING`, `FAILED`, hoặc `PROCESSING` mà giao dịch gần nhất đã quá
 * 15 phút không có kết quả — người bỏ dở ở trang cổng được trả lại (02 UC-A05 E5).
 */
export function canStartPayment(master: MasterDb, invoice: MockInvoice, now = Date.now()): boolean {
  if (invoice.status === 'PENDING' || invoice.status === 'FAILED') return true;
  if (invoice.status !== 'PROCESSING') return false;
  const latest = transactionsOf(master, invoice.id)[0];
  if (!latest) return true;
  return now - Date.parse(latest.createdAt) > PAYMENT_TIMEOUT_MINUTES * MINUTE_MS;
}

// ─── Ghi sổ ────────────────────────────────────────────────────────────────────────────────────────

/** Gửi MAIL-08 kèm liên kết thanh toán. Địa chỉ quản trị có chữ `loimail` giả lập dịch vụ thư lỗi (BR-70). */
export function sendInvoiceMail(master: MasterDb, invoice: MockInvoice, now = Date.now()): boolean {
  const tenant = tenantOfInvoice(master, invoice);
  if (tenant.adminEmail.includes('loimail')) return false;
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
 * `EXPIRED` → `ACTIVE`; kỳ đã bắt đầu thì có hiệu lực ngay, kể cả đổi sang gói của kỳ (BR-82, 07 §7.9).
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

/** Ghi một sự kiện thanh toán nghi vấn để cảnh báo System Admin (EP-03-49). */
function raiseSuspicious(master: MasterDb, invoice: MockInvoice, now: number): void {
  master.platformEvents.push({
    type: 'PAYMENT_SUSPICIOUS',
    subject: invoice.invoiceNo,
    occurredAt: new Date(now).toISOString(),
    link: `/invoices/${invoice.id}`,
  });
}

// ─── Tenant tự kéo thông báo hoá đơn mới (02 §5.8) ───────────────────────────────────────────────

const VND_FORMAT = new Intl.NumberFormat('vi-VN');

/**
 * Phiên của tenant tra Master tìm hoá đơn lập sau lần kéo trước, rồi TỰ ghi thông báo `INVOICE_CREATED` (NOTI-08) vào
 * vùng dữ liệu của mình cho mọi Tenant Admin còn hoạt động. Nền tảng không ghi thẳng vào Tenant DB (BR-88, CH-23).
 */
export function pullInvoiceNotifications(master: MasterDb, tenant: MockTenant, db: TenantDb): void {
  const fresh = master.invoices
    .filter((invoice) => invoice.tenantId === tenant.id && invoice.createdAt > db.invoicesPulledUntil)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (fresh.length === 0) return;
  const admins = db.users.filter((user) => user.roles.includes('TENANT_ADMIN') && user.status === 'ACTIVE');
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

/** Kết quả một lần cổng gọi ngược, theo khuôn `RspCode` / `Message` của cổng (07 §7.9). */
export interface IpnResult {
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

/** Chuỗi thô lưu vào `raw_response` để System Admin đối soát (SCR-18). */
function rawOf(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

/**
 * Xử lý một lần cổng gọi ngược — nguồn chân lý duy nhất của trạng thái thanh toán (07 EP-03-56, BR-10):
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
    recordPlatformAudit(master, { actorAdminId: null, action: 'SECURITY_ALERT', targetType: 'INVOICE', targetId: invoice.invoiceNo, detail: 'IPN sai chữ ký' });
    raiseSuspicious(master, invoice, now);
    return { rspCode: '97', message: 'Invalid signature' };
  }
  if (txn.status !== 'INITIATED') return { rspCode: '02', message: 'Order already confirmed' };

  txn.gatewayTxnNo = params.vnp_TransactionNo ?? null;
  txn.bankCode = params.vnp_BankCode ?? txn.bankCode;
  txn.responseCode = params.vnp_ResponseCode ?? null;
  txn.rawResponse = rawOf(params);
  txn.payDate = new Date(now).toISOString();

  // Cổng gửi số tiền nhân 100 (07 EP-03-54)
  const paidAmount = Number(params.vnp_Amount) / 100;
  if (paidAmount !== invoice.amount) {
    txn.status = 'SUSPICIOUS';
    raiseSuspicious(master, invoice, now);
    return { rspCode: '04', message: 'Invalid amount' };
  }
  if (params.vnp_ResponseCode === '00') {
    txn.status = 'SUCCESS';
    markInvoicePaid(master, invoice, now);
    recordPlatformAudit(master, { actorAdminId: null, action: 'PAYMENT_RECONCILE', targetType: 'INVOICE', targetId: invoice.invoiceNo, detail: `IPN ${txn.txnRef}` });
    return { rspCode: '00', message: 'Confirm Success' };
  }
  txn.status = 'FAILED';
  invoice.status = 'FAILED';
  return { rspCode: '00', message: 'Confirm Success' };
}
