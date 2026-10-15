/**
 * Kiểu dữ liệu thông báo và cảnh báo nền tảng, viết tay theo tài liệu API.
 * Dùng chung vì chuông ở khung trang (components/layout) và trang Trung tâm thông báo (features/notification) đọc cùng nguồn.
 */
import type { PageQuery } from '@/lib/api/pagination';

import type { NotificationType, PlatformAlertType } from './enums';

/** Một thông báo của người dùng doanh nghiệp. */
export interface NotificationItem {
  /** Khoá của thông báo, dùng khi đánh dấu đã đọc. */
  id: number;
  /** Loại thông báo — quyết định biểu tượng và nhãn lọc. */
  type: NotificationType;
  /** Tiêu đề do máy chủ dựng sẵn theo mẫu câu của loại thông báo. */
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

/** Bộ lọc danh sách thông báo. Không có `sort` vì thứ tự luôn là mới nhất trước. */
export interface NotificationListQuery extends Omit<PageQuery, 'sort' | 'q'> {
  /** Chỉ lấy các loại này; rỗng hoặc bỏ trống = mọi loại. */
  type?: NotificationType[];
  /** `true` chỉ lấy đã đọc, `false` chỉ lấy chưa đọc, bỏ trống = cả hai. */
  read?: boolean;
}

/** Kết quả đếm thông báo chưa đọc. */
export interface UnreadCountResponse {
  /** Số thông báo chưa đọc của người đang đăng nhập. */
  unread: number;
}

/** Kết quả "đánh dấu tất cả đã đọc". */
export interface MarkAllReadResponse {
  /** Số thông báo vừa chuyển sang đã đọc. */
  updated: number;
}

/** Một cảnh báo nền tảng của quản trị viên nền tảng — tính tại chỗ, không có trạng thái đã đọc. */
export interface PlatformAlert {
  /** Loại cảnh báo — quyết định biểu tượng và nhãn. */
  type: PlatformAlertType;
  /** Câu cảnh báo do máy chủ dựng sẵn. */
  title: string;
  /** Thời điểm sự việc xảy ra, chuỗi ISO 8601 theo UTC. */
  occurredAt: string;
  /** Đường dẫn tính từ gốc cây quản trị (ví dụ `/tenants/12`) tới trang doanh nghiệp, hoá đơn, nâng cấp hay sao lưu; `null` = không nhấp được. */
  link: string | null;
}
