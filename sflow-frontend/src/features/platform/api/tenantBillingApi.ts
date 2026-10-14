/**
 * CỔNG hợp đồng và hoá đơn nhìn từ phía Tenant Admin (SCR-66) — 07 §7.7, EP-03-50 → 52. Chỉ đọc; luôn lọc theo tenant
 * trong mã thông báo, không nhận tham số tenant nào. Điều kiện là giữ vai trò hệ thống Quản trị doanh nghiệp.
 */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { InvoiceBrief, TenantBillingOverview, TenantInvoiceDetail, TenantInvoiceQuery, TenantSubscription } from '../types/invoice';

import { tenantBillingHttpApi } from './tenantBillingHttpApi';

/** Các thao tác của màn SCR-66. */
export interface TenantBillingApi {
  /** Gói hiện tại, hạn sử dụng, số hoá đơn chưa thanh toán — đầu trang SCR-66. */
  getOverview(): Promise<TenantBillingOverview>;
  /** Các kỳ hợp đồng của chính doanh nghiệp, mới nhất trước, không ghi chú nội bộ (EP-03-50). */
  listSubscriptions(): Promise<TenantSubscription[]>;
  /** Một trang hoá đơn của chính doanh nghiệp, mới nhất trước (EP-03-51). */
  listInvoices(query: TenantInvoiceQuery): Promise<Page<InvoiceBrief>>;
  /** Chi tiết một hoá đơn kèm liên kết thanh toán có chữ ký khi còn trả được (EP-03-52). */
  getInvoice(invoiceNo: string): Promise<TenantInvoiceDetail>;
}

/** Cổng hoá đơn phía tenant — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const tenantBillingApi = selectAdapter<TenantBillingApi>(tenantBillingHttpApi, () =>
  import('@/testing/mocks/tenantBillingMockApi').then((m) => m.tenantBillingMockApi),
);
