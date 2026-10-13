/**
 * MỘT CHỖ XỬ LÝ lỗi: nhận lỗi từ QueryCache/MutationCache, hỏi errorMapping nên làm gì, rồi làm.
 * Đăng ký ở App.tsx bằng registerGlobalErrorHandler — màn hình không tự viết try/catch.
 */
import { notifier } from '@/components/feedback/notifier';
import type { ModuleCode } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import { pathOf, type ScreenCode } from '@/config/screens';
import type { ErrorContext } from '@/lib/query/queryClient';
import { queryClient } from '@/lib/query/queryClient';
import { expireSession, refreshSession } from '@/lib/store/sessionActions';
import { useSessionStore } from '@/lib/store/sessionStore';

import { type AppError, isAppError } from './envelope';
import { resolveErrorAction, type StatusKind } from './errorMapping';
import { navigateTo } from './navigation';

/**
 * Dữ liệu kèm theo khi chuyển SCR-09 — đi bằng `state` của bộ định tuyến, KHÔNG qua địa chỉ (không ai chèn chữ qua URL).
 * Trang SCR-09 tự đổi mã màn, mã quyền, mã mô-đun thành tên nghiệp vụ (02 SCR-09 mục d — không hiện mã kỹ thuật).
 */
export interface StatusPageState {
  error?: {
    code: string;
    serverMessage: string | null;
    serverAction: string | null;
    reference: string | null;
    params: Record<string, string | number>;
  };
  screen?: ScreenCode;
  permissions?: readonly PermissionCode[];
  module?: ModuleCode;
}

export function statusPath(kind: StatusKind): string {
  const { scope, tenantCode } = useSessionStore.getState();
  if (scope === 'PLATFORM') return pathOf('SCR-09', { kind }, 'admin');
  if (scope === 'TENANT' && tenantCode) return pathOf('SCR-09', { kind, tenantCode }, 'tenant');
  return pathOf('SCR-09', { kind }, 'public');
}

export function goToStatusPage(kind: StatusKind, error?: AppError): void {
  const state: StatusPageState | undefined = error
    ? {
        error: {
          code: error.code ?? '',
          serverMessage: error.serverMessage,
          serverAction: error.serverAction,
          reference: error.reference,
          params: error.params,
        },
      }
    : undefined;
  navigateTo(statusPath(kind), { state });
}

export function handleGlobalError(error: unknown, { operation, mode }: ErrorContext): void {
  if (!isAppError(error)) {
    // Lỗi lập trình (không phải phản hồi API): vẫn chỉ hiện câu chung, không lộ chi tiết (NFR-27)
    if (mode !== 'silent') notifier.show({ code: operation === 'read' ? 'MSG-50' : 'MSG-59' });
    return;
  }
  const action = resolveErrorAction(error, operation);

  // Việc của PHIÊN luôn xử lý, kể cả khi trang tự hiển thị lỗi
  if (action.type === 'session-expired') {
    expireSession('MSG-16');
    return;
  }
  if (action.type === 'session-ended') {
    expireSession('MSG-12');
    return;
  }
  if (mode !== 'global') return;

  switch (action.type) {
    case 'status-page':
      if (action.refreshSession) void refreshSession().catch(() => undefined);
      goToStatusPage(action.kind, error);
      return;
    case 'notify':
      notifier.showError(error, operation);
      if (action.refetch) void queryClient.invalidateQueries();
      return;
    case 'fields':
    case 'rate-limited':
    case 'inline':
      notifier.showError(error, operation);
  }
}
