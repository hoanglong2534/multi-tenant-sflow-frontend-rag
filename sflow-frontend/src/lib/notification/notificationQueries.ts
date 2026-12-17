/**
 * Hook dữ liệu thông báo — chuông trên thanh trên cùng và trang Trung tâm thông báo dùng chung. Số chưa đọc được hỏi
 * lại định kỳ bằng `refetchInterval` — không dùng kênh thời gian thực.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { NotificationListQuery } from '@/types/notification';

import { notificationApi } from './notificationApi';

/** Chu kỳ hỏi lại số chưa đọc, mili giây. */
const UNREAD_POLL_MS = 60_000;
/** Số dòng mới nhất bảng thả xuống của chuông lấy về; không phân trang. */
export const BELL_PAGE_SIZE = 10;
/** Số ngày cảnh báo nền tảng chuông của quản trị viên nền tảng lấy về. */
export const BELL_ALERT_DAYS = 7;

/**
 * Đếm thông báo chưa đọc và tự hỏi lại mỗi 60 giây.
 * Lỗi tải thì giữ số cũ, không báo gì.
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
    refetchInterval: UNREAD_POLL_MS,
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
 * Đánh dấu mọi thông báo của người dùng đã đọc. Không hiện thông báo thành công — chuông về 0 chính là phản hồi.
 */
export function useMarkAllRead() {
  return useAppMutation({
    mutationFn: () => notificationApi.markAllRead(),
    invalidate: [queryKeys.notification.all],
  });
}
