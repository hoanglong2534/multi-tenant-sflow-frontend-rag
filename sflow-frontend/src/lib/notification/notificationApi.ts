/**
 * CỔNG dịch vụ THÔNG BÁO (MOD-09) — 07 §6 EP-09-01 → 04, cộng cảnh báo nền tảng EP-03-49 (07 §7).
 * Đặt ở lib/ vì chuông nằm ở khung SCR-08 (components/layout) — phần dùng chung không được import feature (11 §1.3);
 * trang SCR-07 (features/notification) dùng lại đúng cổng này. Tiền lệ: lib/api/sessionApi.ts.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { Page } from '@/lib/api/pagination';
import type {
  MarkAllReadResponse,
  NotificationItem,
  NotificationListQuery,
  PlatformAlert,
  UnreadCountResponse,
} from '@/types/notification';

import { notificationHttpApi } from './notificationHttpApi';

/** Các thao tác với thông báo mà giao diện cần. */
export interface NotificationApi {
  /** Lấy một trang thông báo của chính người gọi, mới nhất trước (EP-09-01). */
  listNotifications(query: NotificationListQuery): Promise<Page<NotificationItem>>;
  /** Đếm thông báo chưa đọc — chuông hỏi lại mỗi 60 giây (EP-09-02, ADR-11). */
  getUnreadCount(): Promise<UnreadCountResponse>;
  /** Đánh dấu một thông báo đã đọc; gọi lại nhiều lần cũng không sao. Trả lại thông báo kèm `link` (EP-09-03). */
  markRead(id: number): Promise<NotificationItem>;
  /** Đánh dấu mọi thông báo của người gọi đã đọc (EP-09-04). */
  markAllRead(): Promise<MarkAllReadResponse>;
  /** Lấy cảnh báo nền tảng trong `days` ngày gần nhất (1–30), không phân trang (EP-03-49). */
  listPlatformAlerts(days: number): Promise<PlatformAlert[]>;
}

/** Cổng thông báo — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const notificationApi = selectAdapter<NotificationApi>(notificationHttpApi, () =>
  import('@/testing/mocks/notificationMockApi').then((m) => m.notificationMockApi),
);
