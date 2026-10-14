/** Hook dữ liệu của hoá đơn và thanh toán — SCR-17 → 20, SCR-66, popup SCR-17-M1. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { InvoiceCreateInput, InvoiceListQuery, MarkPaidInput, PaymentLinkSignature, TenantInvoiceQuery } from '../types/invoice';

import { invoiceApi } from './invoiceApi';
import { paymentApi } from './paymentApi';
import { tenantBillingApi } from './tenantBillingApi';

/**
 * Khoá cần làm mới sau mọi thao tác ghi lên hoá đơn: danh sách và chi tiết hoá đơn, cùng tenant — đánh dấu đã thu đẩy
 * hạn sử dụng và đổi trạng thái tenant, tab Hoá đơn của SCR-15 và cột hoá đơn của SCR-16 cũng đổi theo.
 */
const AFTER_INVOICE_WRITE = [queryKeys.invoices.all, queryKeys.tenants.all];

// ─── Phạm vi nền tảng (SCR-17, 18, 17-M1) ──────────────────────────────────────────────────────────

/** Tải một trang hoá đơn kèm số tổng hợp cho 4 thẻ. */
export function useInvoices(query: InvoiceListQuery) {
  return useQuery({
    queryKey: queryKeys.invoices.list(query),
    queryFn: () => invoiceApi.listInvoices(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Tải chi tiết hoá đơn kèm các lần thử thanh toán. */
export function useInvoice(id: number) {
  return useQuery({
    queryKey: queryKeys.invoices.detail(id),
    queryFn: () => invoiceApi.getInvoice(id),
    meta: { errorMode: 'inline' },
  });
}

/** Lập hoá đơn. Lỗi hiện tại chỗ trong popup (MSG-67, ô sai); trang tự báo MSG-05 / MSG-52 theo `mailSent`. */
export function useCreateInvoice() {
  return useAppMutation({
    mutationFn: (input: InvoiceCreateInput) => invoiceApi.createInvoice(input),
    invalidate: AFTER_INVOICE_WRITE,
    errorMode: 'inline',
  });
}

/** Gửi lại thư thanh toán; trang tự báo MSG-04 kèm địa chỉ thư. */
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

/** Lấy liên kết thanh toán có chữ ký để sao chép (SCR-18). */
export function useCopyPaymentLink() {
  return useAppMutation({ mutationFn: (id: number) => invoiceApi.getPaymentLink(id) });
}

// ─── Phạm vi tenant (SCR-66) ───────────────────────────────────────────────────────────────────────

/** Gói hiện tại, hạn sử dụng và số hoá đơn chưa thanh toán — đầu trang SCR-66. */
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

// ─── Thanh toán công khai (SCR-19, 20) ─────────────────────────────────────────────────────────────

/** Đọc đúng một hoá đơn bằng liên kết có chữ ký. Không thử lại khi lỗi — sai chữ ký thì thử lại cũng vậy. */
export function usePublicInvoice(invoiceNo: string, signature: PaymentLinkSignature) {
  return useQuery({
    queryKey: queryKeys.payment.invoice(invoiceNo, signature.sig),
    queryFn: () => paymentApi.getPublicInvoice(invoiceNo, signature),
    retry: false,
    meta: { errorMode: 'inline' },
  });
}

/** Sinh địa chỉ sang cổng thanh toán. Lỗi hiện tại chỗ (MSG-53, MSG-34, MSG-17 đếm ngược). */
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
