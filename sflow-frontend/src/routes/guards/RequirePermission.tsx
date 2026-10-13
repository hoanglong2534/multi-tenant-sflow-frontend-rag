/**
 * Lớp trong cùng (04 §5.5): tập quyền có mã này không (FR-28). Không → SCR-09 biến thể "không đủ quyền" (MSG-30).
 *
 * ⚠ CHỈ ĐỂ TRẢI NGHIỆM đỡ khó chịu — KHÔNG phải cơ chế bảo mật. Gõ thẳng địa chỉ hay gọi API bằng công cụ dòng lệnh
 * vẫn bị máy chủ chặn bằng 403: NFR-14 đòi kiểm quyền 100% ở tầng máy chủ.
 */
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import type { ScreenAccess, ScreenCode } from '@/config/screens';
import { checkAccess, useAccessSnapshot } from '@/hooks/usePermission';
import { statusPath, type StatusPageState } from '@/lib/api/errorHandler';

export function RequirePermission({
  access,
  screen,
  children,
}: {
  access: Omit<ScreenAccess, 'module'>;
  screen: ScreenCode;
  children: ReactNode;
}) {
  const denial = checkAccess(access, useAccessSnapshot());
  if (!denial) return <>{children}</>;
  const state: StatusPageState = { screen, permissions: access.anyOf ?? [] };
  return <Navigate to={statusPath('forbidden')} state={state} replace />;
}
