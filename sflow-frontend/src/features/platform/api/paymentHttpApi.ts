/** Bộ điều hợp HTTP của cổng thanh toán công khai. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { PaymentReturn, PublicInvoice } from '../types/invoice';

import type { PaymentApi } from './paymentApi';

/**
 * Chỉ nhận địa chỉ cổng thanh toán dạng https trước khi trang chuyển hẳn sang đó —
 * chặn chuỗi `javascript:` hay địa chỉ lạ nếu phản hồi bị sửa giữa đường.
 */
function requireHttpsUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Địa chỉ cổng thanh toán không hợp lệ: "${raw}".`);
  }
  if (url.protocol !== 'https:') {
    throw new Error(`Địa chỉ cổng thanh toán phải dùng https, đang là "${url.protocol}".`);
  }
  return url.href;
}

/** Bộ điều hợp HTTP của cổng thanh toán — gọi máy chủ thật. */
export const paymentHttpApi: PaymentApi = {
  getPublicInvoice: (invoiceNo, { exp, sig }) =>
    http.get<PublicInvoice>('EP-03-53', apiPaths.payment(`/invoices/${encodeURIComponent(invoiceNo)}`), {
      params: { exp, sig },
    }),
  async startPayment(invoiceNo, input) {
    const path = apiPaths.payment(`/invoices/${encodeURIComponent(invoiceNo)}/create-url`);
    const result = await http.post<{ paymentUrl: string }>('EP-03-54', path, input);
    return requireHttpsUrl(result.paymentUrl);
  },
  // Chuyển nguyên chuỗi tham số `vnp_*` cổng đưa về — máy chủ tự kiểm chữ ký
  getPaymentReturn: (gatewayParams) =>
    http.get<PaymentReturn>('EP-03-55', apiPaths.payment('/vnpay-return'), { params: gatewayParams }),
};
