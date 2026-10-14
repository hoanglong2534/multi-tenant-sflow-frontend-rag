/**
 * Hook dữ liệu thông báo — chuông (SCR-08) và trang SCR-07 dùng chung. Đếm chưa đọc hỏi vòng đúng MỘT dòng cấu hình
 * `refetchInterval: 60_000` (04 §5.3, ADR-11) — không kênh thời gian thực.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { NotificationListQuery } from '@/types/notification';

import { notificationApi } from './notificationApi';

/** Chu kỳ hỏi số chưa đọc (07 EP-09-02) */
export const UNREAD_POLL_MS = 60_000;
/** Bảng thả xuống của chuông lấy 10 dòng mới nhất, không phân trang (02 SCR-07 mục g, 07 §1.5) */
export const BELL_PAGE_SIZE = 10;
/** Khoảng cảnh báo nền tảng của chuông System Admin — mặc định EP-03-49 */
export const BELL_ALERT_DAYS = 7;

/**
 * Đếm thông báo chưa đọc và tự hỏi lại mỗi 60 giây.
 * Lỗi tải thì giữ số cũ, không báo gì (02 SCR-07 mục f).
 * @param enabled `false` ở cây admin — System Admin không có trạng thái đọc.
 */
export function useUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.notification.unreadCount,
    queryFn: () => notificationApi.getUnreadCount(),
    enabled,
    refetchInterval: UNREAD_POLL_MS,
    staleTime: 0,
    meta: { errorMode: 'silent' },
  });
}

/** Tải một trang thông báo của người dùng; chuyển trang vẫn giữ trang cũ trên màn trong lúc tải. */
export function useNotificationList(query: NotificationListQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.notification.list(query),
    queryFn: () => notificationApi.listNotifications(query),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 0,
    meta: { errorMode: 'inline' },
  });
}

/** Tải cảnh báo nền tảng trong `days` ngày gần nhất (System Admin). */
export function usePlatformAlerts(days: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.notification.platformAlerts(days),
    queryFn: () => notificationApi.listPlatformAlerts(days),
    enabled,
    staleTime: 0,
    meta: { errorMode: 'inline' },
  });
}

/** Đánh dấu một thông báo đã đọc, rồi làm mới danh sách và số chưa đọc. */
export function useMarkRead() {
  return useAppMutation({
    mutationFn: (id: number) => notificationApi.markRead(id),
    invalidate: [queryKeys.notification.all],
  });
}

/**
 * Đánh dấu mọi thông báo của người dùng đã đọc. Không hiện thông báo thành công — chuông về 0 chính là phản hồi
 * (02 SCR-07 mục e).
 */
export function useMarkAllRead() {
  return useAppMutation({
    mutationFn: () => notificationApi.markAllRead(),
    invalidate: [queryKeys.notification.all],
  });
}
