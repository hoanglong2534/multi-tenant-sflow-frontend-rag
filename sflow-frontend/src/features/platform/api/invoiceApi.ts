/** Cổng hoá đơn phía quản trị nền tảng. Chỉ quản trị viên nền tảng gọi được. */
import type { DownloadedFile } from '@/lib/api/download';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type {
  InvoiceCreateInput,
  InvoiceCreateResult,
  InvoiceDetail,
  InvoiceListQuery,
  InvoiceMailResult,
  InvoicePage,
  MarkPaidInput,
  MarkPaidResult,
  PaymentLink,
} from '../types/invoice';

import { invoiceHttpApi } from './invoiceHttpApi';

/** Các thao tác với hoá đơn mà giao diện quản trị nền tảng cần. */
export interface InvoiceApi {
  /** Lấy một trang hoá đơn kèm số tổng hợp cho 4 thẻ; mặc định hoá đơn quá hạn lên đầu. */
  listInvoices(query: InvoiceListQuery): Promise<InvoicePage>;
  /** Lập hoá đơn cho một kỳ hợp đồng; kỳ đã có hoá đơn chưa huỷ → 422 (mỗi kỳ chỉ một hoá đơn chưa huỷ). */
  createInvoice(input: InvoiceCreateInput): Promise<InvoiceCreateResult>;
  /** Xuất danh sách hoá đơn đúng bộ lọc ra tệp. */
  exportInvoices(query: InvoiceListQuery): Promise<DownloadedFile>;
  /** Chi tiết hoá đơn kèm mọi lần thử thanh toán. */
  getInvoice(id: number): Promise<InvoiceDetail>;
  /** Gửi lại thư báo hoá đơn kèm liên kết thanh toán; dịch vụ thư lỗi → 503. */
  resendInvoiceMail(id: number): Promise<InvoiceMailResult>;
  /** Huỷ hoá đơn chưa thu, lý do 5–500 ký tự; kỳ hợp đồng lập lại được hoá đơn. */
  cancelInvoice(id: number, reason: string): Promise<void>;
  /** Đánh dấu đã thu thủ công kèm ghi chú đối soát; đẩy hạn sử dụng của doanh nghiệp. */
  markInvoicePaid(id: number, input: MarkPaidInput): Promise<MarkPaidResult>;
  /** Liên kết thanh toán có chữ ký để sao chép. */
  getPaymentLink(id: number): Promise<PaymentLink>;
}

/** Cổng hoá đơn — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const invoiceApi = selectAdapter<InvoiceApi>(invoiceHttpApi, () =>
  import('@/testing/mocks/invoiceMockApi').then((m) => m.invoiceMockApi),
);
