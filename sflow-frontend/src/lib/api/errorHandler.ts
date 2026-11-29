/**
 * MỘT CHỖ XỬ LÝ lỗi: nhận lỗi từ QueryCache/MutationCache, hỏi errorMapping nên làm gì, rồi làm.
 * Đăng ký ở main.tsx bằng registerGlobalErrorHandler — màn hình không tự viết try/catch.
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
 * Dữ liệu kèm theo khi chuyển sang trang Trạng thái hệ thống (không có quyền, không tìm thấy…) — đi bằng `state` của
 * bộ định tuyến, KHÔNG qua địa chỉ, để không ai chèn chữ qua URL. Trang đó tự đổi mã màn, mã quyền, mã mô-đun thành tên dễ đọc.
 */
export interface StatusPageState {
  /** Chi tiết lỗi để hiện câu báo; bỏ trống khi chỉ cần câu chung của biến thể. */
  error?: {
    /** Mã thông báo. */
    code: string;
    /** Câu máy chủ đã dựng sẵn. */
    serverMessage: string | null;
    /** Gợi ý việc cần làm máy chủ gửi kèm. */
    serverAction: string | null;
    /** Mã tham chiếu của lỗi máy chủ. */
    reference: string | null;
    /** Tham số điền vào mẫu câu. */
    params: Record<string, string | number>;
  };
  /** Màn người dùng định mở — để hiện tên chức năng bị chặn. */
  screen?: ScreenCode;
  /** Các quyền cần có — để hiện tên quyền còn thiếu. */
  permissions?: readonly PermissionCode[];
  /** Mô-đun cần bật — để hiện tên mô-đun ngoài gói. */
  module?: ModuleCode;
}

/** Đường dẫn trang Trạng thái hệ thống đúng khu (nền tảng, doanh nghiệp hay công khai) theo phiên hiện tại. */
export function statusPath(kind: StatusKind): string {
  const { scope, tenantCode } = useSessionStore.getState();
  if (scope === 'PLATFORM') return pathOf('SCR-09', { kind }, 'admin');
  if (scope === 'TENANT' && tenantCode) return pathOf('SCR-09', { kind, tenantCode }, 'tenant');
  return pathOf('SCR-09', { kind }, 'public');
}

/** Chuyển sang trang Trạng thái hệ thống, mang theo chi tiết lỗi (nếu có) qua `state`. */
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

/** Xử lý một lỗi từ truy vấn hoặc thao tác: hỏi errorMapping nên làm gì rồi làm (báo, chuyển trang, kết thúc phiên). */
export function handleGlobalError(error: unknown, { operation, mode }: ErrorContext): void {
  if (!isAppError(error)) {
    // Lỗi lập trình (không phải phản hồi API): vẫn chỉ hiện câu chung, không lộ chi tiết kỹ thuật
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
  if (mode !== 'global') {
    // Bị từ chối vì thiếu quyền: tập quyền có thể vừa bị gỡ — vẫn nạp lại phiên để menu và bộ chặn tuyến đổi theo ngay,
    // dù trang tự hiển thị lỗi tại chỗ
    if (action.type === 'status-page' && action.refreshSession) void refreshSession().catch(() => undefined);
    return;
  }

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
