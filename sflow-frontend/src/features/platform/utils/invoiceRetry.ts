/**
 * Xét hoá đơn đang chờ kết quả giao dịch (khách đã sang cổng thanh toán nhưng cổng chưa báo về): còn trong thời hạn chờ,
 * hay đã qua mốc được thanh toán lại. Máy chủ chưa trả mốc này thì coi như không biết — giao diện giữ cách hiện cũ.
 */
import type { InvoiceStatus } from '@/types/enums';

/** Phần dữ liệu hoá đơn cần để xét — dòng danh sách, trang chi tiết hay trang thanh toán đều có. */
interface RetryFields {
  /** Trạng thái hoá đơn. */
  status: InvoiceStatus;
  /** Mốc được thanh toán lại, ISO 8601; không có khi máy chủ chưa trả trường này. */
  retryAt?: string | null;
}

/** Mốc được thanh toán lại của một hoá đơn đang xử lý, mili giây; `null` khi không đang xử lý hoặc chưa biết mốc. */
function retryTimeOf(invoice: RetryFields): number | null {
  if (invoice.status !== 'PROCESSING' || !invoice.retryAt) return null;
  const time = Date.parse(invoice.retryAt);
  return Number.isNaN(time) ? null : time;
}

/** Hoá đơn đang chờ kết quả giao dịch và chưa tới mốc được thanh toán lại. */
export function isAwaitingPaymentResult(invoice: RetryFields, now = Date.now()): boolean {
  const retryTime = retryTimeOf(invoice);
  return retryTime !== null && retryTime > now;
}

/** Hoá đơn đang xử lý nhưng đã qua mốc được thanh toán lại — khách bỏ dở ở cổng, giao dịch cũ đã hết hạn. */
export function isPaymentRetryable(invoice: RetryFields, now = Date.now()): boolean {
  const retryTime = retryTimeOf(invoice);
  return retryTime !== null && retryTime <= now;
}
