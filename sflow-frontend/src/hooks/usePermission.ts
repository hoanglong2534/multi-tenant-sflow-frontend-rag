/**
 * Điều kiện hiển thị theo MÃ QUYỀN, không theo tên vai trò.
 *
 * ⚠ Chỉ để TRẢI NGHIỆM — ẩn nút, ẩn menu. Thẩm quyền thật nằm ở máy chủ: mọi điểm cuối đều kiểm quyền;
 * người gõ thẳng địa chỉ hoặc gọi API bằng công cụ dòng lệnh vẫn bị chặn bằng 403.
 */
import { useShallow } from 'zustand/react/shallow';

import type { ModuleFlags } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import type { ScreenAccess } from '@/config/screens';
import { useSessionStore } from '@/lib/store/sessionStore';

/** Những gì cần để quyết hiển thị: tập quyền, vai trò quản trị doanh nghiệp, mô-đun bật. */
export interface AccessSnapshot {
  /** Mã quyền của người dùng. */
  permissions: readonly PermissionCode[];
  /** `true` khi người dùng là quản trị doanh nghiệp. */
  isTenantAdmin: boolean;
  /** Mô-đun đang bật; `null` ở phạm vi nền tảng. */
  modules: ModuleFlags | null;
}

/** Lý do bị chặn: mô-đun ngoài gói, không đủ quyền; `null` = được phép. */
export type AccessDenial = 'module' | 'forbidden' | null;

/** Kiểm quyền truy cập một màn — hàm thuần, dùng chung cho chặn tuyến, lọc menu và nút bấm. Kiểm mô-đun trước quyền. */
export function checkAccess(access: ScreenAccess | undefined, snapshot: AccessSnapshot): AccessDenial {
  if (!access) return null;
  if (access.module && snapshot.modules && !snapshot.modules[access.module]) return 'module';
  if (access.tenantAdmin && !snapshot.isTenantAdmin) return 'forbidden';
  if (access.anyOf && !access.anyOf.some((code) => snapshot.permissions.includes(code))) return 'forbidden';
  return null;
}

/** Hook đọc tập quyền, vai trò, mô-đun từ phiên để truyền cho `checkAccess`. */
export function useAccessSnapshot(): AccessSnapshot {
  return useSessionStore(
    useShallow((s) => ({ permissions: s.permissions, isTenantAdmin: s.isTenantAdmin, modules: s.modules })),
  );
}

/** Có ÍT NHẤT MỘT trong các quyền — ví dụ `usePermission('TICKET_APPROVE')` để hiện nút Duyệt */
export function usePermission(...codes: PermissionCode[]): boolean {
  const permissions = useSessionStore((s) => s.permissions);
  return codes.some((code) => permissions.includes(code));
}
