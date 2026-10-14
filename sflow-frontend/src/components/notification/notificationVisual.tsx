/**
 * Biểu tượng + sắc thái của từng loại thông báo (02 SCR-07 mục d "Biểu tượng loại") và cảnh báo nền tảng.
 * Một bảng dùng chung cho chuông và trang SCR-07.
 */
import {
  AuditOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CloudServerOutlined,
  CloudSyncOutlined,
  DatabaseOutlined,
  DollarOutlined,
  EditOutlined,
  FileTextOutlined,
  InboxOutlined,
  MinusCircleOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  SwapOutlined,
  UserAddOutlined,
  UserSwitchOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';

import type { NotificationType, PlatformAlertType } from '@/types/enums';

/** Sắc thái màu của ô biểu tượng: màu chủ đạo, thành công, cảnh báo, lỗi. */
export type NotificationTone = 'primary' | 'success' | 'warning' | 'error';

/** Biểu tượng và sắc thái của một loại. */
export interface VisualStyle {
  /** Biểu tượng hiện trong ô vuông đầu dòng. */
  icon: ReactNode;
  /** Sắc thái màu của ô. */
  tone: NotificationTone;
}

/** Biểu tượng và sắc thái của 13 loại thông báo tenant. */
export const NOTIFICATION_VISUAL: Record<NotificationType, VisualStyle> = {
  TICKET_ASSIGNED: { icon: <InboxOutlined />, tone: 'primary' },
  TICKET_APPROVED: { icon: <CheckCircleOutlined />, tone: 'success' },
  TICKET_REJECTED: { icon: <CloseCircleOutlined />, tone: 'error' },
  TICKET_REVISION: { icon: <EditOutlined />, tone: 'warning' },
  DELEGATION_RECEIVED: { icon: <UserSwitchOutlined />, tone: 'primary' },
  TICKET_OVERDUE: { icon: <ClockCircleOutlined />, tone: 'warning' },
  ACCOUNT_CREATED: { icon: <UserAddOutlined />, tone: 'success' },
  INVOICE_CREATED: { icon: <FileTextOutlined />, tone: 'primary' },
  TRANSFER_REQUESTED: { icon: <SwapOutlined />, tone: 'primary' },
  CANCEL_REQUESTED: { icon: <StopOutlined />, tone: 'warning' },
  REQUEST_DECIDED: { icon: <AuditOutlined />, tone: 'primary' },
  CONFIG_WARNING: { icon: <WarningOutlined />, tone: 'warning' },
  TICKET_CANCELLED: { icon: <MinusCircleOutlined />, tone: 'error' },
};

/** Biểu tượng và sắc thái của 5 loại cảnh báo nền tảng. */
export const ALERT_VISUAL: Record<PlatformAlertType, VisualStyle> = {
  TENANT_PROVISION_FAILED: { icon: <DatabaseOutlined />, tone: 'error' },
  PAYMENT_SUSPICIOUS: { icon: <DollarOutlined />, tone: 'warning' },
  SECURITY_ALERT: { icon: <SafetyCertificateOutlined />, tone: 'error' },
  SCHEMA_UPGRADE_FAILED: { icon: <CloudSyncOutlined />, tone: 'error' },
  BACKUP_FAILED: { icon: <CloudServerOutlined />, tone: 'warning' },
};
