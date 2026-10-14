/**
 * Thông số vùng dùng chung cho các hàm định dạng.
 * Giờ luôn theo giờ Việt Nam: máy chủ lưu UTC (07 §1.6), người dùng là doanh nghiệp trong nước (01 §8).
 */
import type { Language } from '@/types/enums';

/** Múi giờ dùng để hiện mọi thời điểm. */
export const DISPLAY_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Đổi ngôn ngữ giao diện thành mã vùng của `Intl`. Tiếng Anh dùng `en-GB` để ngày vẫn viết trước tháng như bản tiếng Việt. */
export function intlLocale(language: Language): string {
  return language === 'en' ? 'en-GB' : 'vi-VN';
}
