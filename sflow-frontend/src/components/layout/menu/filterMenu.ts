/**
 * Lọc menu theo tập quyền ∩ mô-đun gói đang bật. Mục không đủ điều kiện KHÔNG được vẽ — khác với vô hiệu hoá.
 * Ẩn menu không phải kiểm soát truy cập: máy chủ vẫn chặn bằng 403.
 */
import { checkAccess, type AccessSnapshot } from '@/hooks/usePermission';

import type { MenuEntry } from './menuTypes';

/** Giữ lại các mục menu người dùng được mở. */
export function filterMenu(entries: readonly MenuEntry[], snapshot: AccessSnapshot): MenuEntry[] {
  return entries.filter((entry) => checkAccess(entry.access, snapshot) === null);
}
