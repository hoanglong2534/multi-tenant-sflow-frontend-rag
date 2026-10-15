/**
 * Bộ điều hợp MOCK của cổng thông báo — cùng giao diện NotificationApi, cùng hành vi máy chủ thật:
 * mọi truy vấn lọc cứng theo người gọi; thông báo của người khác → 404, không phải 403 (không lộ sự tồn tại).
 * Cảnh báo nền tảng tính tại chỗ từ dữ liệu Master, không lưu trạng thái đã đọc.
 */
import type { NotificationApi } from '@/lib/notification/notificationApi';
import type { NotificationItem } from '@/types/notification';

import { pullInvoiceNotifications } from './billing';
import { getDb, saveDb } from './db';
import type { MockNotification } from './model';
import { delay, fail } from './mockServer';
import { advanceUpgrades } from './operations';
import { platformAlertsSince } from './platformAlerts';
import { requireSystemAdmin } from './platformContext';
import { paginate } from './query';
import { tenantSession } from './tenantContext';

const DAY_MS = 86_400_000;
const MIN_ALERT_DAYS = 1;
const MAX_ALERT_DAYS = 30;

/** Đổi một dòng bảng thành đúng hình dạng phản hồi danh sách thông báo (bỏ các cột nội bộ như `userId`, `refCode`). */
function toItem(row: MockNotification): NotificationItem {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    content: row.content,
    link: row.link,
    isRead: row.isRead,
    createdAt: row.createdAt,
  };
}

/** Thứ tự cố định của danh sách thông báo: mới nhất trước, cùng thời điểm thì khoá lớn trước. */
function newestFirst(a: MockNotification, b: MockNotification): number {
  return b.createdAt.localeCompare(a.createdAt) || b.id - a.id;
}

/** Bộ điều hợp mock của cổng thông báo. */
export const notificationMockApi: NotificationApi = {
  async listNotifications({ page, size, type, read }) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-09-01');
    pullInvoiceNotifications(getDb().master, tenant, db);
    saveDb();
    const rows = db.notifications
      .filter((notification) => notification.userId === user.id)
      .filter((notification) => !type?.length || type.includes(notification.type))
      .filter((notification) => read === undefined || notification.isRead === read)
      .sort(newestFirst);
    const result = paginate('EP-09-01', rows, { page, size }, {}, null);
    return { items: result.items.map(toItem), meta: { ...result.meta, sort: 'createdAt,desc' } };
  },

  async getUnreadCount() {
    await delay();
    const { tenant, db, user } = tenantSession('EP-09-02');
    // Chuông hỏi mỗi 60 giây — lượt hỏi này cũng là lúc doanh nghiệp tự kéo hoá đơn mới từ Master về
    pullInvoiceNotifications(getDb().master, tenant, db);
    saveDb();
    const unread = db.notifications.filter((notification) => notification.userId === user.id && !notification.isRead);
    return { unread: unread.length };
  },

  async markRead(id) {
    await delay();
    const { db, user } = tenantSession('EP-09-03');
    const row = db.notifications.find((notification) => notification.id === id && notification.userId === user.id);
    if (!row) {
      fail('EP-09-03', 404, 'MSG-32');
    }
    row.isRead = true;
    saveDb();
    return toItem(row);
  },

  async markAllRead() {
    await delay();
    const { db, user } = tenantSession('EP-09-04');
    let updated = 0;
    for (const notification of db.notifications) {
      if (notification.userId === user.id && !notification.isRead) {
        notification.isRead = true;
        updated += 1;
      }
    }
    saveDb();
    return { updated };
  },

  async listPlatformAlerts(days) {
    await delay();
    requireSystemAdmin('EP-03-49');
    const isValidDays = Number.isInteger(days) && days >= MIN_ALERT_DAYS && days <= MAX_ALERT_DAYS;
    if (!isValidDays) {
      fail('EP-03-49', 400, 'MSG-58', { params: { n: 1 } });
    }
    const master = getDb().master;
    // Lần nâng cấp đang chạy có thể vừa xong — chốt trước khi tính để cảnh báo lỗi hiện ngay
    if (advanceUpgrades(master)) saveDb();
    const since = new Date(Date.now() - days * DAY_MS).toISOString();
    return platformAlertsSince(master, since);
  },
};
