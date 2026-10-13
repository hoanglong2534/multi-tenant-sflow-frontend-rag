/**
 * Lọc menu theo tập quyền ∩ mô-đun gói bật (FR-22, FR-75). Mục không đủ điều kiện KHÔNG được render — khác với
 * vô hiệu hoá (02 SCR-08 mục e). Ẩn menu không phải kiểm soát truy cập: máy chủ vẫn chặn bằng 403 (NFR-14).
 */
import { checkAccess, type AccessSnapshot } from '@/hooks/usePermission';

import type { MenuEntry } from './menuTypes';

export function filterMenu(entries: readonly MenuEntry[], snapshot: AccessSnapshot): MenuEntry[] {
  return entries.filter((entry) => checkAccess(entry.access, snapshot) === null);
}
