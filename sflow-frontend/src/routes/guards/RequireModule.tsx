/**
 * Lớp giữa (04 §5.5): gói dịch vụ có bật mô-đun không (FR-75). Không → SCR-09 biến thể "mô-đun ngoài gói" (MSG-31).
 * CHỈ ĐỂ TRẢI NGHIỆM — máy chủ chặn bằng 403 MSG-31 (07 §1.11).
 */
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import type { ModuleCode } from '@/config/modules';
import type { ScreenCode } from '@/config/screens';
import { useModuleEnabled } from '@/hooks/useModuleEnabled';
import { statusPath, type StatusPageState } from '@/lib/api/errorHandler';

export function RequireModule({ module, screen, children }: { module: ModuleCode; screen: ScreenCode; children: ReactNode }) {
  const enabled = useModuleEnabled(module);
  if (enabled) return <>{children}</>;
  const state: StatusPageState = { screen, module };
  return <Navigate to={statusPath('module')} state={state} replace />;
}
