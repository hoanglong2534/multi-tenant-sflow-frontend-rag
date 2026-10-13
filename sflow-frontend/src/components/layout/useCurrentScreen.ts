/** Màn đang mở (mã SCR) — để đánh dấu mục menu và dựng đường dẫn phân cấp. Khớp mẫu ít tham số nhất trước. */
import { matchPath, useLocation } from 'react-router-dom';

import { absolutePattern, SCREEN_CODES, screenOf, type ScreenCode } from '@/config/screens';

export function useCurrentScreen(tree: 'admin' | 'tenant'): ScreenCode | null {
  const { pathname } = useLocation();
  let best: { code: ScreenCode; params: number } | null = null;
  for (const code of SCREEN_CODES) {
    for (const route of screenOf(code).routes) {
      if (route.tree !== tree) continue;
      const pattern = absolutePattern(route);
      if (!matchPath({ path: pattern, end: true }, pathname)) continue;
      const params = (pattern.match(/:/g) ?? []).length;
      if (!best || params < best.params) best = { code, params };
    }
  }
  return best?.code ?? null;
}
