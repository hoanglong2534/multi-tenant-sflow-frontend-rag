/**
 * Điều kiện hiển thị theo MÃ QUYỀN, không theo tên vai trò (04 §5.2, 11 §10.5).
 *
 * ⚠ Chỉ để TRẢI NGHIỆM — ẩn nút, ẩn menu. Thẩm quyền thật nằm ở máy chủ: mọi điểm cuối kiểm quyền 100% (NFR-14);
 * người gõ thẳng địa chỉ hoặc gọi API bằng công cụ dòng lệnh vẫn bị chặn bằng 403.
 */
import { useShallow } from 'zustand/react/shallow';

import type { ModuleFlags } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import type { ScreenAccess } from '@/config/screens';
import { useSessionStore } from '@/lib/store/sessionStore';

export interface AccessSnapshot {
  permissions: readonly PermissionCode[];
  isTenantAdmin: boolean;
  modules: ModuleFlags | null;
}

export type AccessDenial = 'module' | 'forbidden' | null;

/** Hàm thuần — dùng chung cho guard tuyến, lọc menu và nút bấm. Mô-đun kiểm trước quyền (04 §5.5) */
export function checkAccess(access: ScreenAccess | undefined, snapshot: AccessSnapshot): AccessDenial {
  if (!access) return null;
  if (access.module && snapshot.modules && !snapshot.modules[access.module]) return 'module';
  if (access.tenantAdmin && !snapshot.isTenantAdmin) return 'forbidden';
  if (access.anyOf && !access.anyOf.some((code) => snapshot.permissions.includes(code))) return 'forbidden';
  return null;
}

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
