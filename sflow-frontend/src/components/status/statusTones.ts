/**
 * Sắc thái nhãn `StatusTag` cho các trạng thái dùng ở nhiều màn — một bảng, để cùng trạng thái luôn cùng màu.
 * Tenant: SCR-13, 15 (L02), SCR-21 (L04). Kỳ hợp đồng: SCR-15, 16 (L02), SCR-66 (L03).
 */
import type { SubscriptionStatus, TenantStatus } from '@/types/enums';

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
