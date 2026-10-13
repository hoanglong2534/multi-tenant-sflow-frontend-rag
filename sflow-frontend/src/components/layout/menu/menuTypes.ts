/** Kiểu dùng chung của hai cây menu — sinh từ danh mục màn hình config/screens.ts, không viết cứng nhãn hay quyền. */
import type { MenuGroup, ScreenAccess, ScreenCode } from '@/config/screens';

export interface MenuEntry {
  code: ScreenCode;
  /** null = mục cấp một (bảng điều khiển) */
  group: MenuGroup | null;
  order: number;
  access?: ScreenAccess;
}
