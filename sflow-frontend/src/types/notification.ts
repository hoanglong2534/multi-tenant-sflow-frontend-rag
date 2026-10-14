/**
 * Hợp đồng dữ liệu của THÔNG BÁO (MOD-09) — viết tay từ 07 §6 (EP-09-01 → 04) và §7 (EP-03-49).
 * Dùng chung vì chuông ở khung SCR-08 (components/layout) và trang SCR-07 (features/notification) đọc cùng nguồn.
 */
import type { PageQuery } from '@/lib/api/pagination';

import type { NotificationType, PlatformAlertType } from './enums';

/** Một thông báo của người dùng tenant — một dòng của EP-09-01. */
export interface NotificationItem {
  /** Khoá của thông báo, dùng khi đánh dấu đã đọc. */
  id: number;
  /** Loại thông báo — quyết định biểu tượng và nhãn lọc (NOTI-01 → 13). */
  type: NotificationType;
  /** Tiêu đề do máy chủ dựng sẵn theo mẫu NOTI-xx (02 §16.3). */
  title: string;
  /** Nội dung chi tiết, tối đa 1000 ký tự. */
  content: string;
  /**
   * Đường dẫn tới đối tượng liên quan, tính từ gốc cây tenant (ví dụ `/tickets/NGHIPHEP-202609-0001`);
   * `null` khi thông báo không có đối tượng — dòng đó không nhấp được.
   */
  link: string | null;
  /** `true` khi người dùng đã đọc. */
  isRead: boolean;
  /** Thời điểm tạo, chuỗi ISO 8601 theo UTC. */
  createdAt: string;
}

/** Bộ lọc danh sách thông báo (EP-09-01). Không có `sort` vì thứ tự luôn là mới nhất trước (02 SCR-07 mục g). */
export interface NotificationListQuery extends Omit<PageQuery, 'sort' | 'q'> {
  /** Chỉ lấy các loại này; rỗng hoặc bỏ trống = mọi loại. */
  type?: NotificationType[];
  /** `true` chỉ lấy đã đọc, `false` chỉ lấy chưa đọc, bỏ trống = cả hai. */
  read?: boolean;
}

/** Kết quả đếm thông báo chưa đọc (EP-09-02). */
export interface UnreadCountResponse {
  /** Số thông báo chưa đọc của người đang đăng nhập. */
  unread: number;
}

/** Kết quả "đánh dấu tất cả đã đọc" (EP-09-04). */
export interface MarkAllReadResponse {
  /** Số thông báo vừa chuyển sang đã đọc. */
  updated: number;
}

/** Một cảnh báo nền tảng của System Admin (EP-03-49) — tính tại chỗ, không có trạng thái đã đọc. */
export interface PlatformAlert {
  /** Loại cảnh báo — quyết định biểu tượng và nhãn. */
  type: PlatformAlertType;
  /** Câu cảnh báo do máy chủ dựng sẵn. */
  title: string;
  /** Thời điểm sự việc xảy ra, chuỗi ISO 8601 theo UTC. */
  occurredAt: string;
  /** Đường dẫn tính từ gốc cây admin (ví dụ `/tenants/12`) tới SCR-15, 18, 22, 23; `null` = không nhấp được. */
  link: string | null;
}
