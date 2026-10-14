/**
 * CỔNG thanh toán công khai (SCR-19, SCR-20) — 07 §7.8, EP-03-53 → 55. Không có `TenantContext`, không mã thông báo:
 * chỉ tin chữ ký của liên kết. Sai chữ ký, quá hạn, hoặc không có hoá đơn → cùng một lỗi 404 MSG-32.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { PaymentLinkSignature, PaymentReturn, PaymentStartInput, PublicInvoice } from '../types/invoice';

import { paymentHttpApi } from './paymentHttpApi';

/** Các thao tác của trang thanh toán và trang kết quả. */
export interface PaymentApi {
  /** Đọc đúng một hoá đơn bằng liên kết có chữ ký; đã huỷ → 422 MSG-68 (EP-03-53). */
  getPublicInvoice(invoiceNo: string, signature: PaymentLinkSignature): Promise<PublicInvoice>;
  /**
   * Sinh địa chỉ sang cổng thanh toán; hoá đơn chuyển `PROCESSING` (EP-03-54). Giao dịch trước còn hạn → 409 MSG-34 ·
   * không dựng được yêu cầu → 503 MSG-53 · gọi dồn dập → 429 MSG-17.
   * @returns địa chỉ trình duyệt phải chuyển tới.
   */
  startPayment(invoiceNo: string, input: PaymentStartInput): Promise<string>;
  /** Kết quả để hiển thị khi người dùng quay về — chỉ đọc trạng thái đã ghi, không ghi sổ (EP-03-55). */
  getPaymentReturn(gatewayParams: URLSearchParams): Promise<PaymentReturn>;
}

/** Cổng thanh toán — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const paymentApi = selectAdapter<PaymentApi>(paymentHttpApi, () =>
  import('@/testing/mocks/paymentMockApi').then((m) => m.paymentMockApi),
);
