/**
 * Menu khu doanh nghiệp — bảy nhóm. Mỗi mục mang mã quyền và mã mô-đun của màn (config/screens.ts),
 * được lọc ở filterMenu.ts theo TẬP QUYỀN ∩ MÔ-ĐUN GÓI BẬT, không theo tên vai trò.
 */
import type { MenuGroup } from '@/config/screens';

import { buildMenu } from './buildMenu';

/** Thứ tự các nhóm menu của khu doanh nghiệp. */
export const TENANT_MENU_GROUPS: readonly MenuGroup[] = [
  'organization',
  'forms',
  'workflows',
  'tickets',
  'reports',
  'assistant',
  'system',
];

/** Các mục menu của khu doanh nghiệp, chưa lọc theo quyền. */
export const tenantMenu = buildMenu('tenant', TENANT_MENU_GROUPS);
