/** Hook dữ liệu của hoá đơn và thanh toán: phía quản trị nền tảng, phía doanh nghiệp và trang thanh toán công khai. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { InvoiceCreateInput, InvoiceListQuery, MarkPaidInput, PaymentLinkSignature, TenantInvoiceQuery } from '../types/invoice';

import { invoiceApi, type InvoiceApi } from './invoiceApi';
import { paymentApi } from './paymentApi';
import { tenantBillingApi } from './tenantBillingApi';

/**
 * Khoá cần làm mới sau mọi thao tác ghi lên hoá đơn: danh sách và chi tiết hoá đơn, cùng tenant — đánh dấu đã thu đẩy
 * hạn sử dụng và đổi trạng thái doanh nghiệp, nên tab Hoá đơn ở chi tiết doanh nghiệp và cột hoá đơn ở trang hợp đồng cũng đổi theo.
 */
const AFTER_INVOICE_WRITE = [queryKeys.invoices.all, queryKeys.tenants.all];
/** Chờ thêm sau mốc được thanh toán lại rồi mới hỏi lại máy chủ, mili giây — để máy chủ chắc chắn đã qua mốc. */
const RETRY_REFRESH_GRACE_MS = 1_000;

// ─── Phía quản trị nền tảng (danh sách, chi tiết, lập hoá đơn) ──────────────────────────────────────────────────────────

/** Tải một trang hoá đơn kèm số tổng hợp cho 4 thẻ. */
export function useInvoices(query: InvoiceListQuery) {
  return useQuery({
    queryKey: queryKeys.invoices.list(query),
    queryFn: () => invoiceApi.listInvoices(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Tải chi tiết hoá đơn kèm các lần thử thanh toán; `id` là `null` (khoá trên địa chỉ trang sai dạng) thì không gọi máy chủ. */
export function useInvoice(id: number | null) {
  return useQuery({
    queryKey: queryKeys.invoices.detail(id ?? 0),
    queryFn: () => invoiceApi.getInvoice(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'inline' },
  });
}

/** Lập hoá đơn. Lỗi hiện tại chỗ trong popup (kỳ đã có hoá đơn, ô sai); trang tự báo "đã lập và gửi thư" hoặc "chưa gửi được thư" theo `mailSent`. */
export function useCreateInvoice() {
  return useAppMutation({
    mutationFn: (input: InvoiceCreateInput) => invoiceApi.createInvoice(input),
    invalidate: AFTER_INVOICE_WRITE,
    errorMode: 'inline',
  });
}

/** Gửi lại thư thanh toán; trang tự báo "đã gửi lại thư" kèm địa chỉ thư. */
export function useResendInvoiceMail() {
  return useAppMutation({ mutationFn: (id: number) => invoiceApi.resendInvoiceMail(id) });
}

/** Huỷ hoá đơn kèm lý do. Lỗi hiện trong popup lý do. */
export function useCancelInvoice() {
  return useAppMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => invoiceApi.cancelInvoice(id, reason),
    invalidate: AFTER_INVOICE_WRITE,
    successCode: 'MSG-01',
    errorMode: 'inline',
  });
}

/** Đánh dấu đã thu thủ công kèm ghi chú đối soát. Lỗi hiện trong popup ghi chú. */
export function useMarkInvoicePaid() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: MarkPaidInput }) => invoiceApi.markInvoicePaid(id, input),
    invalidate: AFTER_INVOICE_WRITE,
    successCode: 'MSG-01',
    errorMode: 'inline',
  });
}

/** Lấy liên kết thanh toán có chữ ký để sao chép (ở chi tiết hoá đơn). */
export function useCopyPaymentLink() {
  return useAppMutation({ mutationFn: (id: number) => invoiceApi.getPaymentLink(id) });
}

// ─── Phía quản trị doanh nghiệp (Hợp đồng và hoá đơn) ───────────────────────────────────────────────────────────────────────

/** Gói hiện tại, hạn sử dụng và số hoá đơn chưa thanh toán — đầu trang Hợp đồng và hoá đơn. */
export function useBillingOverview() {
  return useQuery({
    queryKey: queryKeys.billing.overview,
    queryFn: () => tenantBillingApi.getOverview(),
    meta: { errorMode: 'inline' },
  });
}

/** Các kỳ hợp đồng của chính doanh nghiệp. */
export function useBillingSubscriptions() {
  return useQuery({
    queryKey: queryKeys.billing.subscriptions,
    queryFn: () => tenantBillingApi.listSubscriptions(),
    meta: { errorMode: 'inline' },
  });
}

/** Một trang hoá đơn của chính doanh nghiệp. */
export function useBillingInvoices(query: TenantInvoiceQuery) {
  return useQuery({
    queryKey: queryKeys.billing.invoices(query),
    queryFn: () => tenantBillingApi.listInvoices(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Lấy chi tiết một hoá đơn kèm liên kết thanh toán — gọi khi bấm *Thanh toán* để có chữ ký mới nhất. */
export function useOpenBillingInvoice() {
  return useAppMutation({ mutationFn: (invoiceNo: string) => tenantBillingApi.getInvoice(invoiceNo), invalidate: [queryKeys.billing.all] });
}

// ─── Trang thanh toán công khai và kết quả thanh toán ─────────────────────────────────────────────────────────────

/** Đọc đúng một hoá đơn bằng liên kết có chữ ký. Không thử lại khi lỗi — sai chữ ký thì thử lại cũng vậy. */
export function usePublicInvoice(invoiceNo: string, signature: PaymentLinkSignature) {
  return useQuery({
    queryKey: queryKeys.payment.invoice(invoiceNo, signature.sig),
    queryFn: () => paymentApi.getPublicInvoice(invoiceNo, signature),
    retry: false,
    meta: { errorMode: 'inline' },
    // Đang có giao dịch chờ kết quả: tới mốc được thanh toán lại thì tự hỏi lại, nút Tiến hành thanh toán tự mở
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data || data.payable || !data.retryAt) return false;
      const waitMs = Date.parse(data.retryAt) - Date.now();
      if (Number.isNaN(waitMs)) return false;
      return Math.max(waitMs, 0) + RETRY_REFRESH_GRACE_MS;
    },
  });
}

/** Sinh địa chỉ sang cổng thanh toán. Lỗi hiện tại chỗ: không tạo được yêu cầu, giao dịch trước còn hạn, thao tác quá nhanh (đếm ngược). */
export function useStartPayment() {
  return useAppMutation({
    mutationFn: ({ invoiceNo, bankCode, ...signature }: PaymentLinkSignature & { invoiceNo: string; bankCode?: string }) =>
      paymentApi.startPayment(invoiceNo, { ...signature, bankCode }),
    errorMode: 'inline',
  });
}

/** Kết quả khi người dùng quay về từ cổng — đọc lại mỗi lần bấm *Tải lại trang*. */
export function usePaymentReturn(gatewayParams: URLSearchParams, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.payment.result(gatewayParams.toString()),
    queryFn: () => paymentApi.getPaymentReturn(gatewayParams),
    enabled,
    retry: false,
    staleTime: 0,
    meta: { errorMode: 'inline' },
  });
}

/** Xuất ra tệp theo đúng bộ lọc đang xem — nút Xuất của trang gọi hàm này. */
export const exportInvoices: InvoiceApi['exportInvoices'] = (...args) => invoiceApi.exportInvoices(...args);
