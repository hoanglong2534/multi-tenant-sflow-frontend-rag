/** Kiểu dùng chung của hai cây menu — sinh từ danh mục màn hình config/screens.ts, không viết cứng nhãn hay quyền. */
import type { MenuGroup, ScreenAccess, ScreenCode } from '@/config/screens';

/** Một mục menu. */
export interface MenuEntry {
  /** Mã màn mà mục mở ra. */
  code: ScreenCode;
  /** null = mục cấp một (bảng điều khiển) */
  group: MenuGroup | null;
  /** Thứ tự trong nhóm. */
  order: number;
  /** Điều kiện hiển thị của màn. */
  access?: ScreenAccess;
}
