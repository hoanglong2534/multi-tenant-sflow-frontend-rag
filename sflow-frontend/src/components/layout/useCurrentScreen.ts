/** Màn đang mở (mã SCR) — để đánh dấu mục menu và dựng đường dẫn phân cấp. Khớp mẫu ít tham số nhất trước. */
import { useLocation } from 'react-router-dom';

import { screenOfPathname, type ScreenCode } from '@/config/screens';

export function useCurrentScreen(tree: 'admin' | 'tenant'): ScreenCode | null {
  const { pathname } = useLocation();
  return screenOfPathname(pathname, tree);
}
