/**
 * Sắc thái nhãn `StatusTag` cho các trạng thái dùng ở nhiều màn — một bảng, để cùng trạng thái luôn cùng màu.
 * Tenant: SCR-13, 15 (L02), SCR-21 (L04). Kỳ hợp đồng: SCR-15, 16 (L02), SCR-66 (L03). Hoá đơn, giao dịch: SCR-15, 17,
 * 18, 66 (L03).
 */
import type { InvoiceStatus, PaymentStatus, SubscriptionStatus, TenantStatus } from '@/types/enums';

import type { StatusTone } from './StatusTag';

/** Sắc thái của 7 trạng thái tenant: lỗi đỏ · đang chạy xanh dương · hoạt động xanh lá · khoá, hết hạn vàng · chấm dứt xám. */
export const TENANT_STATUS_TONE: Record<TenantStatus, StatusTone> = {
  PENDING: 'info',
  PROVISIONING: 'info',
  PROVISION_FAILED: 'error',
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  EXPIRED: 'warning',
  TERMINATED: 'neutral',
};

/** Sắc thái của 4 trạng thái kỳ hợp đồng. */
export const SUBSCRIPTION_STATUS_TONE: Record<SubscriptionStatus, StatusTone> = {
  PENDING: 'info',
  ACTIVE: 'success',
  EXPIRED: 'neutral',
  CANCELLED: 'neutral',
};

/** Sắc thái của 5 trạng thái hoá đơn: chờ vàng · đang xử lý xanh dương · đã thu xanh lá · thất bại đỏ · huỷ xám. */
export const INVOICE_STATUS_TONE: Record<InvoiceStatus, StatusTone> = {
  PENDING: 'warning',
  PROCESSING: 'info',
  PAID: 'success',
  FAILED: 'error',
  CANCELLED: 'neutral',
};

/** Sắc thái của 4 trạng thái giao dịch — `SUSPICIOUS` tô đỏ cho nổi bật (02 SCR-18 mục d). */
export const PAYMENT_STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  INITIATED: 'info',
  SUCCESS: 'success',
  FAILED: 'neutral',
  SUSPICIOUS: 'error',
};
