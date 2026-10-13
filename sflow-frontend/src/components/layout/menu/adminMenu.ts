/** Menu phạm vi nền tảng — sáu nhóm theo 02 §12.2 và 04 §5.1. System Admin không qua RBAC nên không lọc theo quyền. */
import type { MenuGroup } from '@/config/screens';

import { buildMenu } from './buildMenu';

export const ADMIN_MENU_GROUPS: readonly MenuGroup[] = [
  'packages',
  'tenants',
  'finance',
  'operations',
  'platformReports',
  'platformSystem',
];

export const adminMenu = buildMenu('admin', ADMIN_MENU_GROUPS);
