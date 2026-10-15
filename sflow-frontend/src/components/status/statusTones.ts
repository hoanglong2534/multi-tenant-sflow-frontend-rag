/**
 * Sắc thái nhãn `StatusTag` cho các trạng thái dùng ở nhiều màn — một bảng, để cùng trạng thái luôn cùng màu.
 * Tenant: SCR-13, 15, 22. Kỳ hợp đồng: SCR-15, 16, 66. Hoá đơn, giao dịch: SCR-15, 17, 18, 66. Nâng cấp cấu trúc: SCR-22.
 * Sao lưu: SCR-23. Tài khoản quản trị: SCR-25.
 */
import type {
  BackupStatus,
  InvoiceStatus,
  PaymentStatus,
  SchemaUpgradeStatus,
  SubscriptionStatus,
  SystemAdminStatus,
  TenantStatus,
} from '@/types/enums';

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

/** Sắc thái của 3 trạng thái nâng cấp cấu trúc: đang chạy xanh dương · xong xanh lá · lỗi đỏ. */
export const SCHEMA_UPGRADE_STATUS_TONE: Record<SchemaUpgradeStatus, StatusTone> = {
  RUNNING: 'info',
  SUCCESS: 'success',
  FAILED: 'error',
};

/** Sắc thái của 4 trạng thái bản sao lưu — bản đã dọn tô xám vì không còn tệp để tải. */
export const BACKUP_STATUS_TONE: Record<BackupStatus, StatusTone> = {
  RUNNING: 'info',
  SUCCESS: 'success',
  FAILED: 'error',
  PURGED: 'neutral',
};

/** Sắc thái trạng thái tài khoản quản trị nền tảng. */
export const SYSTEM_ADMIN_STATUS_TONE: Record<SystemAdminStatus, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
};
