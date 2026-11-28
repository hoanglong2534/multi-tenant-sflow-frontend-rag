/**
 * Cổng thanh toán công khai (trang thanh toán hoá đơn và trang kết quả). Không đăng nhập, không mã đăng nhập:
 * chỉ tin chữ ký của liên kết. Sai chữ ký, quá hạn, hoặc không có hoá đơn → cùng một lỗi 404 "không tìm thấy".
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { PaymentLinkSignature, PaymentReturn, PaymentStartInput, PublicInvoice } from '../types/invoice';

import { paymentHttpApi } from './paymentHttpApi';

/** Các thao tác của trang thanh toán và trang kết quả. */
export interface PaymentApi {
  /** Đọc đúng một hoá đơn bằng liên kết có chữ ký; hoá đơn đã huỷ → 422. */
  getPublicInvoice(invoiceNo: string, signature: PaymentLinkSignature): Promise<PublicInvoice>;
  /**
   * Sinh địa chỉ sang cổng thanh toán; hoá đơn chuyển `PROCESSING`. Giao dịch trước còn hạn → 409 ·
   * không dựng được yêu cầu → 503 · gọi dồn dập → 429.
   * @returns địa chỉ trình duyệt phải chuyển tới.
   */
  startPayment(invoiceNo: string, input: PaymentStartInput): Promise<string>;
  /** Kết quả để hiển thị khi người dùng quay về từ cổng — chỉ đọc trạng thái đã ghi, không ghi sổ. */
  getPaymentReturn(gatewayParams: URLSearchParams): Promise<PaymentReturn>;
}

/** Cổng thanh toán — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const paymentApi = selectAdapter<PaymentApi>(paymentHttpApi, () =>
  import('@/testing/mocks/paymentMockApi').then((m) => m.paymentMockApi),
);
