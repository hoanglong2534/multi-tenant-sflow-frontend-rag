/**
 * Menu phạm vi tenant — bảy nhóm theo 02 §12.3. Mỗi mục mang mã quyền và mã mô-đun của màn (config/screens.ts),
 * được lọc ở filterMenu.ts theo TẬP QUYỀN ∩ MÔ-ĐUN GÓI BẬT, không theo tên vai trò (04 §5.2).
 */
import type { MenuGroup } from '@/config/screens';

import { buildMenu } from './buildMenu';

export const TENANT_MENU_GROUPS: readonly MenuGroup[] = [
  'organization',
  'forms',
  'workflows',
  'tickets',
  'reports',
  'assistant',
  'system',
];

export const tenantMenu = buildMenu('tenant', TENANT_MENU_GROUPS);
