/**
 * Sắc thái nhãn `StatusTag` cho các trạng thái dùng ở nhiều màn — một bảng, để cùng trạng thái luôn cùng màu.
 * Gồm trạng thái doanh nghiệp, kỳ hợp đồng, hoá đơn, giao dịch, nâng cấp cấu trúc, sao lưu, tài khoản quản trị nền tảng,
 * tài khoản nhân viên, quy trình, mẫu đơn, đơn và bước của đơn, độ ưu tiên, đề nghị chuyển việc / huỷ đơn, tài liệu tri thức.
 */
import type {
  BackupStatus,
  DocStatus,
  FormStatus,
  InvoiceStatus,
  PaymentStatus,
  Priority,
  RequestStatus,
  SchemaUpgradeStatus,
  SubscriptionStatus,
  SystemAdminStatus,
  TenantStatus,
  TicketStatus,
  TicketStepStatus,
  UserStatus,
  WorkflowStatus,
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

/** Sắc thái của 4 trạng thái giao dịch — `SUSPICIOUS` (nghi vấn) tô đỏ cho nổi bật. */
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

/** Sắc thái của 3 trạng thái tài khoản nhân viên: hoạt động xanh lá · bị khoá vàng · đã nghỉ việc xám. */
export const USER_STATUS_TONE: Record<UserStatus, StatusTone> = {
  ACTIVE: 'success',
  LOCKED: 'warning',
  INACTIVE: 'neutral',
};

/** Sắc thái của 3 trạng thái quy trình: nháp xanh dương · đang dùng xanh lá · lưu trữ xám. */
export const WORKFLOW_STATUS_TONE: Record<WorkflowStatus, StatusTone> = {
  DRAFT: 'info',
  PUBLISHED: 'success',
  ARCHIVED: 'neutral',
};

/** Sắc thái của 3 trạng thái mẫu đơn: nháp xanh dương · đang dùng xanh lá · đã thu hồi hoặc lưu trữ xám. */
export const FORM_STATUS_TONE: Record<FormStatus, StatusTone> = {
  DRAFT: 'info',
  PUBLISHED: 'success',
  ARCHIVED: 'neutral',
};

/** Sắc thái 7 trạng thái đơn: đang chạy xanh dương · chờ hiệu chỉnh vàng · duyệt xanh lá · từ chối đỏ · nháp, huỷ, thu hồi xám. */
export const TICKET_STATUS_TONE: Record<TicketStatus, StatusTone> = {
  DRAFT: 'neutral',
  PENDING: 'info',
  REVISION_REQUESTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  CANCELLED: 'neutral',
  RECALLED: 'neutral',
};

/** Sắc thái 5 trạng thái bước của đơn: đang xử lý xanh dương · xong xanh lá · chuyển tiếp vàng · chờ, bỏ qua xám. */
export const TICKET_STEP_STATUS_TONE: Record<TicketStepStatus, StatusTone> = {
  WAITING: 'neutral',
  IN_PROGRESS: 'info',
  DONE: 'success',
  FORWARDED: 'warning',
  SKIPPED: 'neutral',
};

/** Sắc thái độ ưu tiên — chỉ hiện khi khác bình thường: thấp xám · cao vàng · khẩn đỏ. */
export const PRIORITY_TONE: Record<Priority, StatusTone> = {
  LOW: 'neutral',
  NORMAL: 'neutral',
  HIGH: 'warning',
  URGENT: 'error',
};

/** Sắc thái 4 trạng thái đề nghị: chờ quyết vàng · chấp thuận xanh lá · từ chối đỏ · tự đóng xám. */
export const REQUEST_STATUS_TONE: Record<RequestStatus, StatusTone> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  CANCELLED: 'neutral',
};

/** Sắc thái 4 trạng thái tài liệu tri thức: chờ xử lý xám · đang xử lý xanh dương · dùng được xanh lá · lỗi đỏ. */
export const DOC_STATUS_TONE: Record<DocStatus, StatusTone> = {
  UPLOADED: 'neutral',
  PROCESSING: 'info',
  INDEXED: 'success',
  FAILED: 'error',
};
