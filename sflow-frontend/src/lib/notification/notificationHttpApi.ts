/** Bộ điều hợp HTTP của cổng thông báo: gọi API thông báo và API cảnh báo nền tảng. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';
import type {
  MarkAllReadResponse,
  NotificationItem,
  PlatformAlert,
  UnreadCountResponse,
} from '@/types/notification';

import type { NotificationApi } from './notificationApi';

/** Bộ điều hợp HTTP của cổng thông báo — gọi máy chủ thật. */
export const notificationHttpApi: NotificationApi = {
  listNotifications: ({ page, size, type, read }) => {
    const readFilter = read === undefined ? undefined : String(read);
    return http.getPage<NotificationItem>('EP-09-01', apiPaths.tenant('/notifications'), {
      params: toPageParams({ page, size }, { type, read: readFilter }),
    });
  },
  getUnreadCount: () => http.get<UnreadCountResponse>('EP-09-02', apiPaths.tenant('/notifications/unread-count')),
  markRead: (id) => http.patch<NotificationItem>('EP-09-03', apiPaths.tenant(`/notifications/${id}/read`)),
  markAllRead: () => http.post<MarkAllReadResponse>('EP-09-04', apiPaths.tenant('/notifications/read-all')),
  listPlatformAlerts: (days) =>
    http.getList<PlatformAlert>('EP-03-49', apiPaths.admin('/notifications'), { params: { days } }),
};
