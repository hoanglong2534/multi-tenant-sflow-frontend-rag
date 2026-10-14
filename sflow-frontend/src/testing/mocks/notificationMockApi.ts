/**
 * Bộ điều hợp MOCK của cổng thông báo — cùng giao diện NotificationApi, cùng hành vi 07 §6:
 * mọi truy vấn lọc cứng theo người gọi; thông báo của người khác → 404 MSG-32, không phải 403 (không lộ sự tồn tại).
 * EP-03-49 tính cảnh báo tại chỗ từ dữ liệu Master, không lưu trạng thái đã đọc.
 */
import viNotify from '@/locales/vi/g_notify.json';
import type { NotificationApi } from '@/lib/notification/notificationApi';
import type { PlatformAlertType } from '@/types/enums';
import type { NotificationItem, PlatformAlert } from '@/types/notification';

import { pullInvoiceNotifications } from './billing';
import { getDb, saveDb } from './db';
import type { MockNotification, MockPlatformEvent } from './model';
import { delay, fail, requireClaims } from './mockServer';
import { paginate } from './query';
import { tenantSession } from './tenantContext';

const DAY_MS = 86_400_000;
const MIN_ALERT_DAYS = 1;
const MAX_ALERT_DAYS = 30;
const ALERT_TITLES = viNotify.alertTitle as Record<PlatformAlertType, string>;

/** Đổi một dòng bảng thành đúng hình dạng phản hồi của EP-09-01 (bỏ các cột nội bộ như `userId`, `refCode`). */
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

/** Dựng một cảnh báo nền tảng từ sự kiện vận hành. */
function toAlert(event: MockPlatformEvent): PlatformAlert {
  return {
    type: event.type,
    title: ALERT_TITLES[event.type].replace('{{doiTuong}}', event.subject),
    occurredAt: event.occurredAt,
    link: event.link,
  };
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
    // Chuông hỏi mỗi 60 giây — lượt hỏi này cũng là lúc tenant tự kéo hoá đơn mới từ Master về (02 §5.8)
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
    const claims = requireClaims('EP-03-49', 'PLATFORM');
    const admin = getDb().master.systemAdmins.find((candidate) => String(candidate.id) === claims.sub);
    if (!admin) {
      fail('EP-03-49', 401, 'MSG-16');
    }
    if (admin.status !== 'ACTIVE') {
      fail('EP-03-49', 403, 'MSG-12');
    }
    const isValidDays = Number.isInteger(days) && days >= MIN_ALERT_DAYS && days <= MAX_ALERT_DAYS;
    if (!isValidDays) {
      fail('EP-03-49', 400, 'MSG-58', { params: { n: 1 } });
    }
    const since = new Date(Date.now() - days * DAY_MS).toISOString();
    return getDb()
      .master.platformEvents.filter((event) => event.occurredAt >= since)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map(toAlert);
  },
};
