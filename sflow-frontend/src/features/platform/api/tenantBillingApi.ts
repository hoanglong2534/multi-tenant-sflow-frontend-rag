/**
 * Cổng hợp đồng và hoá đơn nhìn từ phía quản trị doanh nghiệp. Chỉ đọc; máy chủ luôn lọc theo doanh nghiệp trong
 * mã đăng nhập, không nhận tham số doanh nghiệp nào. Điều kiện là giữ vai trò hệ thống Quản trị doanh nghiệp.
 */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { InvoiceBrief, TenantBillingOverview, TenantInvoiceDetail, TenantInvoiceQuery, TenantSubscription } from '../types/invoice';

import { tenantBillingHttpApi } from './tenantBillingHttpApi';

/** Các thao tác của trang Hợp đồng và hoá đơn của doanh nghiệp. */
export interface TenantBillingApi {
  /** Gói hiện tại, hạn sử dụng, số hoá đơn chưa thanh toán — phần đầu trang. */
  getOverview(): Promise<TenantBillingOverview>;
  /** Các kỳ hợp đồng của chính doanh nghiệp, mới nhất trước, không có ghi chú nội bộ. */
  listSubscriptions(): Promise<TenantSubscription[]>;
  /** Một trang hoá đơn của chính doanh nghiệp, mới nhất trước. */
  listInvoices(query: TenantInvoiceQuery): Promise<Page<InvoiceBrief>>;
  /** Chi tiết một hoá đơn kèm liên kết thanh toán có chữ ký khi còn trả được. */
  getInvoice(invoiceNo: string): Promise<TenantInvoiceDetail>;
}

/** Cổng hoá đơn phía tenant — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const tenantBillingApi = selectAdapter<TenantBillingApi>(tenantBillingHttpApi, () =>
  import('@/testing/mocks/tenantBillingMockApi').then((m) => m.tenantBillingMockApi),
);
