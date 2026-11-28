/**
 * Phát thông báo trong ứng dụng — như `NotificationService.push` của máy chủ: ghi một dòng `notifications` vào vùng dữ
 * liệu của doanh nghiệp, tiêu đề và nội dung dựng từ mẫu câu của loại thông báo (nguồn ở locales/vi/g_notify.json).
 * Máy chủ thật dựng câu theo ngôn ngữ người nhận; mock luôn dựng tiếng Việt.
 * Lô sau (giao đơn, uỷ quyền, hoá đơn…) gọi `pushNotification` thay vì tự ghi bảng.
 */
import viNotify from '@/locales/vi/g_notify.json';
import type { NotificationType } from '@/types/enums';
import { PACKAGE_NAME_FORMAT, packageNameWithWord } from '@/utils/text/packageName';

import type { MockNotification, TenantDb } from './model';

const TITLE_MAX_LENGTH = 200;
const CONTENT_MAX_LENGTH = 1000;

/** Mẫu câu theo loại thông báo: tên mẫu (`title`, `content`, `contentCompleted`…) → câu có chỗ `{{thamSo}}`. */
type Templates = Record<NotificationType, Record<string, string>>;
const TEMPLATES = viNotify.noti as unknown as Templates;

/** Giá trị điền vào chỗ `{{tenThamSo}}` của mẫu câu. */
export type NotiParams = Record<string, string | number>;

/** Thay mọi `{{tenThamSo}}` trong mẫu bằng giá trị tương ứng; thiếu giá trị thì để trống. `{{tenGoi, goi}}` qua định dạng tên gói. */
function fillTemplate(template: string, params: NotiParams): string {
  return template.replace(/\{\{(\w+)(?:,\s*(\w+))?\}\}/g, (_match, key: string, format: string | undefined) => {
    const value = String(params[key] ?? '');
    return format === PACKAGE_NAME_FORMAT ? packageNameWithWord(value) : value;
  });
}

/** Chọn biến thể câu cho các loại thông báo có nhiều cách nói (ví dụ "sắp quá hạn" / "đã quá hạn"). */
export interface NotiVariant {
  /** Tên mẫu tiêu đề, mặc định `title`. */
  titleKey?: string;
  /** Tên mẫu nội dung, mặc định `content`. */
  contentKey?: string;
}

/** Dựng tiêu đề và nội dung của một thông báo từ mẫu NOTI-xx. */
function renderNoti(type: NotificationType, params: NotiParams, variant: NotiVariant = {}): { title: string; content: string } {
  const template = TEMPLATES[type];
  const titleTemplate = template[variant.titleKey ?? 'title'] ?? '';
  const contentTemplate = template[variant.contentKey ?? 'content'] ?? '';
  return {
    title: fillTemplate(titleTemplate, params),
    content: fillTemplate(contentTemplate, params),
  };
}

/** Dữ liệu cần để phát một thông báo. */
interface PushInput extends NotiVariant {
  /** Người nhận. */
  userId: number;
  /** Loại thông báo. */
  type: NotificationType;
  /** Giá trị điền vào mẫu câu. */
  params: NotiParams;
  /** Đường dẫn tới đối tượng, tính từ gốc cây tenant; `null` = không nhấp được. */
  link: string | null;
  /** Số hoá đơn ở Master với loại `INVOICE_CREATED`. */
  refCode?: string | null;
  /** Đánh dấu sẵn đã đọc — chỉ seed dùng. */
  isRead?: boolean;
  /** Thời điểm tạo; bỏ trống = bây giờ. */
  createdAt?: string;
}

/** Ghi một thông báo mới vào vùng dữ liệu của tenant và trả lại dòng vừa ghi. */
export function pushNotification(db: TenantDb, input: PushInput): MockNotification {
  const { title, content } = renderNoti(input.type, input.params, input);
  db.seq.notification += 1;
  const row: MockNotification = {
    id: db.seq.notification,
    userId: input.userId,
    type: input.type,
    refCode: input.refCode ?? null,
    title: title.slice(0, TITLE_MAX_LENGTH),
    content: content.slice(0, CONTENT_MAX_LENGTH),
    link: input.link,
    isRead: input.isRead ?? false,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  db.notifications.push(row);
  return row;
}
