/** Bộ điều hợp HTTP của cổng thanh toán công khai — 07 §7.8 (EP-03-53 → 55). */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { PaymentReturn, PublicInvoice } from '../types/invoice';

import type { PaymentApi } from './paymentApi';

/** Bộ điều hợp HTTP của cổng thanh toán — gọi máy chủ thật. */
export const paymentHttpApi: PaymentApi = {
  getPublicInvoice: (invoiceNo, { exp, sig }) =>
    http.get<PublicInvoice>('EP-03-53', apiPaths.payment(`/invoices/${encodeURIComponent(invoiceNo)}`), {
      params: { exp, sig },
    }),
  async startPayment(invoiceNo, input) {
    const path = apiPaths.payment(`/invoices/${encodeURIComponent(invoiceNo)}/create-url`);
    const result = await http.post<{ paymentUrl: string }>('EP-03-54', path, input);
    return result.paymentUrl;
  },
  // Chuyển nguyên chuỗi tham số `vnp_*` cổng đưa về — máy chủ tự kiểm chữ ký (07 EP-03-55)
  getPaymentReturn: (gatewayParams) =>
    http.get<PaymentReturn>('EP-03-55', apiPaths.payment('/vnpay-return'), { params: gatewayParams }),
};
