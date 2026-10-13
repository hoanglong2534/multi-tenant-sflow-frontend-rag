/** Dựng danh sách mục menu của một cây từ danh mục 68 màn — adminMenu.ts và tenantMenu.ts dùng chung. */
import { SCREEN_CODES, screenOf, type MenuGroup } from '@/config/screens';

import type { MenuEntry } from './menuTypes';

export function buildMenu(tree: 'admin' | 'tenant', groupOrder: readonly MenuGroup[]): MenuEntry[] {
  return SCREEN_CODES.flatMap((code) => {
    const def = screenOf(code);
    const menu = def.menu?.[tree];
    return menu ? [{ code, group: menu.group, order: menu.order, access: def.access }] : [];
  }).sort((a, b) => {
    const groupA = a.group === null ? -1 : groupOrder.indexOf(a.group);
    const groupB = b.group === null ? -1 : groupOrder.indexOf(b.group);
    return groupA - groupB || a.order - b.order;
  });
}
