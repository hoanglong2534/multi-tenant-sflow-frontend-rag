/** Hook tìm màn đang mở (mã màn) — để đánh dấu mục menu và dựng đường dẫn phân cấp. Khớp mẫu ít tham số nhất trước. */
import { useLocation } from 'react-router-dom';

import { screenOfPathname, type ScreenCode } from '@/config/screens';

/** Mã màn đang mở trong cây `tree`; `null` khi không khớp màn nào. */
export function useCurrentScreen(tree: 'admin' | 'tenant'): ScreenCode | null {
  const { pathname } = useLocation();
  return screenOfPathname(pathname, tree);
}
