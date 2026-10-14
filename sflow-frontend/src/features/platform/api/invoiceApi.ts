/** CỔNG hoá đơn phạm vi nền tảng (MOD-03) — 07 §7.4, EP-03-24 → 31. Chỉ System Admin gọi được. */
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
  /** Lấy một trang hoá đơn kèm số tổng hợp cho 4 thẻ; mặc định hoá đơn quá hạn lên đầu (EP-03-24). */
  listInvoices(query: InvoiceListQuery): Promise<InvoicePage>;
  /** Lập hoá đơn cho một kỳ hợp đồng; kỳ đã có hoá đơn chưa huỷ → 422 MSG-67 (EP-03-25, BR-09). */
  createInvoice(input: InvoiceCreateInput): Promise<InvoiceCreateResult>;
  /** Xuất danh sách hoá đơn đúng bộ lọc ra tệp (EP-03-26). */
  exportInvoices(query: InvoiceListQuery): Promise<DownloadedFile>;
  /** Chi tiết hoá đơn kèm mọi lần thử thanh toán (EP-03-27). */
  getInvoice(id: number): Promise<InvoiceDetail>;
  /** Gửi lại thư thanh toán MAIL-08; dịch vụ thư lỗi → 503 MSG-52 (EP-03-28). */
  resendInvoiceMail(id: number): Promise<InvoiceMailResult>;
  /** Huỷ hoá đơn chưa thu, lý do 5–500 ký tự; kỳ hợp đồng lập lại được hoá đơn (EP-03-29). */
  cancelInvoice(id: number, reason: string): Promise<void>;
  /** Đánh dấu đã thu thủ công kèm ghi chú đối soát; đẩy hạn sử dụng (EP-03-30). */
  markInvoicePaid(id: number, input: MarkPaidInput): Promise<MarkPaidResult>;
  /** Liên kết thanh toán có chữ ký để sao chép (EP-03-31). */
  getPaymentLink(id: number): Promise<PaymentLink>;
}

/** Cổng hoá đơn — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const invoiceApi = selectAdapter<InvoiceApi>(invoiceHttpApi, () =>
  import('@/testing/mocks/invoiceMockApi').then((m) => m.invoiceMockApi),
);
