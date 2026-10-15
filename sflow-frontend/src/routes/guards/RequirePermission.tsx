/**
 * Lớp chặn tuyến trong cùng: người dùng có quyền mở màn không. Không → trang Trạng thái hệ thống, biến thể "không đủ quyền".
 *
 * ⚠ CHỈ ĐỂ TRẢI NGHIỆM — KHÔNG phải cơ chế bảo mật. Gõ thẳng địa chỉ hay gọi API bằng công cụ dòng lệnh
 * vẫn bị máy chủ chặn bằng 403: máy chủ kiểm quyền ở mọi điểm cuối.
 */
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import type { ScreenAccess, ScreenCode } from '@/config/screens';
import { checkAccess, useAccessSnapshot } from '@/hooks/usePermission';
import { statusPath, type StatusPageState } from '@/lib/api/errorHandler';

/** Chỉ vẽ `children` khi người dùng có quyền theo `access`; không thì chuyển sang trang báo không đủ quyền. */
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
