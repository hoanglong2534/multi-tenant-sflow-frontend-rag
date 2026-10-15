/**
 * Lớp chặn tuyến ở giữa: gói dịch vụ của doanh nghiệp có bật mô-đun của màn không. Không → trang Trạng thái hệ thống,
 * biến thể "mô-đun ngoài gói". CHỈ ĐỂ TRẢI NGHIỆM — máy chủ vẫn chặn bằng 403.
 */
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import type { ModuleCode } from '@/config/modules';
import type { ScreenCode } from '@/config/screens';
import { useModuleEnabled } from '@/hooks/useModuleEnabled';
import { statusPath, type StatusPageState } from '@/lib/api/errorHandler';

/** Chỉ vẽ `children` khi gói dịch vụ bật mô-đun `module`; không thì chuyển sang trang báo mô-đun ngoài gói. */
export function RequireModule({ module, screen, children }: { module: ModuleCode; screen: ScreenCode; children: ReactNode }) {
  const enabled = useModuleEnabled(module);
  if (enabled) return <>{children}</>;
  const state: StatusPageState = { screen, module };
  return <Navigate to={statusPath('module')} state={state} replace />;
}
