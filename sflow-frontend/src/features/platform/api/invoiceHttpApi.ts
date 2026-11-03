/** Bộ điều hợp HTTP của cổng hoá đơn phía quản trị nền tảng. */
import type { PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  InvoiceCreateResult,
  InvoiceDetail,
  InvoiceListItem,
  InvoiceListQuery,
  InvoiceMailResult,
  InvoiceSummary,
  MarkPaidResult,
  PaymentLink,
} from '../types/invoice';

import type { InvoiceApi } from './invoiceApi';

/** Tên tệp dự phòng khi máy chủ không gửi `Content-Disposition`. */
const EXPORT_FALLBACK_NAME = 'hoa-don.xlsx';

/** Dựng tham số truy vấn của danh sách hoá đơn; trạng thái chọn nhiều viết lặp `status=A&status=B`. */
function toInvoiceParams({ status, tenantId, issueFrom, issueTo, overdueOnly, ...page }: InvoiceListQuery) {
  return toPageParams(page, {
    status,
    tenantId: tenantId === undefined ? undefined : String(tenantId),
    issueFrom,
    issueTo,
    overdueOnly: overdueOnly ? 'true' : undefined,
  });
}

/** Bộ điều hợp HTTP của cổng hoá đơn — gọi máy chủ thật. */
export const invoiceHttpApi: InvoiceApi = {
  async listInvoices(query) {
    const page = await http.getPage<InvoiceListItem>('EP-03-24', apiPaths.admin('/invoices'), { params: toInvoiceParams(query) });
    // Số tổng hợp của 4 thẻ đi kèm trong `meta` — tài liệu API chưa có, giao diện tự thêm, chờ duyệt (EP-03-24)
    const meta = page.meta as PageMeta & { summary?: InvoiceSummary | null };
    return { ...page, summary: meta.summary ?? undefined };
  },
  createInvoice: (input) => http.post<InvoiceCreateResult>('EP-03-25', apiPaths.admin('/invoices'), input),
  exportInvoices: (query) => {
    const { page: _page, size: _size, ...filter } = query;
    return http.download('EP-03-26', apiPaths.admin('/invoices/export'), EXPORT_FALLBACK_NAME, { params: toInvoiceParams(filter) });
  },
  getInvoice: (id) => http.get<InvoiceDetail>('EP-03-27', apiPaths.admin(`/invoices/${id}`)),
  resendInvoiceMail: (id) => http.post<InvoiceMailResult>('EP-03-28', apiPaths.admin(`/invoices/${id}/resend-mail`)),
  async cancelInvoice(id, reason) {
    await http.post<null>('EP-03-29', apiPaths.admin(`/invoices/${id}/cancel`), { reason });
  },
  markInvoicePaid: (id, input) => http.post<MarkPaidResult>('EP-03-30', apiPaths.admin(`/invoices/${id}/mark-paid`), input),
  getPaymentLink: (id) => http.get<PaymentLink>('EP-03-31', apiPaths.admin(`/invoices/${id}/payment-link`)),
};
