/**
 * Cổng dịch vụ thông báo: danh sách, số chưa đọc, đánh dấu đã đọc; cộng cảnh báo nền tảng cho quản trị viên nền tảng.
 * Đặt ở lib/ vì chuông nằm ở khung trang (components/layout) — phần dùng chung không được import từ feature;
 * trang Trung tâm thông báo (features/notification) dùng lại đúng cổng này.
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
  /** Lấy một trang thông báo của chính người gọi, mới nhất trước. */
  listNotifications(query: NotificationListQuery): Promise<Page<NotificationItem>>;
  /** Đếm thông báo chưa đọc — chuông hỏi lại mỗi 60 giây. */
  getUnreadCount(): Promise<UnreadCountResponse>;
  /** Đánh dấu một thông báo đã đọc; gọi lại nhiều lần cũng không sao. Trả lại thông báo kèm `link`. */
  markRead(id: number): Promise<NotificationItem>;
  /** Đánh dấu mọi thông báo của người gọi đã đọc. */
  markAllRead(): Promise<MarkAllReadResponse>;
  /** Lấy cảnh báo nền tảng trong `days` ngày gần nhất (1–30), không phân trang. */
  listPlatformAlerts(days: number): Promise<PlatformAlert[]>;
}

/** Cổng thông báo — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const notificationApi = selectAdapter<NotificationApi>(notificationHttpApi, () =>
  import('@/testing/mocks/notificationMockApi').then((m) => m.notificationMockApi),
);
