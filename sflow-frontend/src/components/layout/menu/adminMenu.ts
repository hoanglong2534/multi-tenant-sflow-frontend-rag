/** Menu khu quản trị nền tảng — sáu nhóm. Quản trị viên nền tảng không dùng phân quyền theo vai trò nên không lọc theo quyền. */
import type { MenuGroup } from '@/config/screens';

import { buildMenu } from './buildMenu';

/** Thứ tự các nhóm menu của khu quản trị nền tảng. */
export const ADMIN_MENU_GROUPS: readonly MenuGroup[] = [
  'packages',
  'tenants',
  'finance',
  'operations',
  'platformReports',
  'platformSystem',
];

/** Các mục menu của khu quản trị nền tảng. */
export const adminMenu = buildMenu('admin', ADMIN_MENU_GROUPS);
