/**
 * ÁNH XẠ LỖI — MỘT chỗ duy nhất quyết định "lỗi này thì làm gì" (04 §5.4, §6.3.2; 07 §1.4).
 * Hàm THUẦN: không điều hướng, không hiển thị. errorHandler.ts thực thi quyết định; notifier hiển thị.
 *
 * Bảng đủ 8 mã HTTP của 07 §1.4 (7 mã của 04 §6.3.2 + 503), phân nhánh theo `error.code`, không chỉ theo HTTP.
 */
import type { MsgCode } from '@/config/messages';

import { type AppError, NETWORK_ERROR_STATUS } from './envelope';

/** Đọc hay ghi — quyết định MSG-50 *không tải được* hay MSG-59 *thao tác chưa thực hiện* */
export type Operation = 'read' | 'write';

/** 7 biến thể của SCR-09 (02 SCR-09 mục e) */
export const STATUS_KINDS = ['forbidden', 'module', 'not-found', 'quota', 'tenant-locked', 'gone', 'server-error'] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

export type ErrorAction =
  /** 401 ngoài điểm cuối đăng nhập: xoá phiên, về đăng nhập kèm MSG-16, nhớ màn đang dở (02 SCR-08 mục e) */
  | { type: 'session-expired' }
  /** Tài khoản bị khoá giữa phiên (MSG-12): kết thúc phiên, về đăng nhập kèm lý do */
  | { type: 'session-ended'; code: MsgCode }
  /** Điều hướng SCR-09 đúng biến thể; 403 bất ngờ thì nạp lại tập quyền (07 EP-04-15) */
  | { type: 'status-page'; kind: StatusKind; code: MsgCode; refreshSession: boolean }
  /** Hiện thông báo; `refetch` = tải lại dữ liệu sau 409 */
  | { type: 'notify'; code: MsgCode; refetch: boolean }
  /** 400 có `fields` — đánh dấu từng ô; trang có biểu mẫu tự xử lý qua useServerFieldErrors */
  | { type: 'fields'; code: MsgCode }
  /** 429 MSG-17 — ở lại màn hiện tại, đếm ngược theo Retry-After */
  | { type: 'rate-limited'; code: MsgCode; seconds: number }
  /** Lỗi ở điểm cuối đăng nhập — trang đăng nhập hiển thị tại chỗ, bộ chặn KHÔNG điều hướng (07 §1.4) */
  | { type: 'inline'; code: MsgCode };

const TENANT_STATE_CODES: readonly MsgCode[] = ['MSG-13', 'MSG-14', 'MSG-15', 'MSG-18'];
const QUOTA_CODES: readonly MsgCode[] = ['MSG-40', 'MSG-41', 'MSG-42', 'MSG-43', 'MSG-44', 'MSG-45', 'MSG-112'];

/**
 * Mã được phép hiển thị: mã máy chủ nếu có trong 02 §15, không thì mã chung theo thao tác.
 * Không bao giờ hiển thị mã lạ, vết lỗi hay câu chữ ngoài kho thông báo (NFR-27).
 */
export function displayCodeOf(error: AppError, operation: Operation): MsgCode {
  if (error.code) return error.code;
  return operation === 'read' ? 'MSG-50' : 'MSG-59';
}

export function resolveErrorAction(error: AppError, operation: Operation): ErrorAction {
  const fallback: MsgCode = operation === 'read' ? 'MSG-50' : 'MSG-59';

  // Không có phản hồi: mất mạng hoặc máy chủ không chạy
  if (error.status === NETWORK_ERROR_STATUS) return { type: 'notify', code: fallback, refetch: false };

  const code = displayCodeOf(error, operation);

  if (error.status === 429 && code === 'MSG-17') {
    return { type: 'rate-limited', code, seconds: error.retryAfterSec ?? 60 };
  }
  // Điểm cuối đăng nhập: MSG-10, 11, 12, 13, 14, 15, 18, 32, 51 hiển thị tại chỗ ở SCR-01/02
  if (error.isLoginEndpoint) return { type: 'inline', code };

  switch (error.status) {
    case 400:
      return { type: 'fields', code: error.code ?? 'MSG-58' };
    case 401:
      return { type: 'session-expired' };
    case 403:
      if (code === 'MSG-31') return { type: 'status-page', kind: 'module', code, refreshSession: false };
      if (TENANT_STATE_CODES.includes(code)) return { type: 'status-page', kind: 'tenant-locked', code, refreshSession: false };
      if (code === 'MSG-12') return { type: 'session-ended', code };
      return { type: 'status-page', kind: 'forbidden', code: 'MSG-30', refreshSession: true };
    case 404:
      // Đọc một đối tượng không thấy → SCR-09; thao tác trên đối tượng đã mất → báo tại chỗ (07 §1.4)
      return operation === 'read'
        ? { type: 'status-page', kind: 'not-found', code: 'MSG-32', refreshSession: false }
        : { type: 'notify', code: 'MSG-32', refetch: true };
    case 409:
      return { type: 'notify', code, refetch: true };
    case 422:
      return { type: 'notify', code, refetch: false };
    case 429:
      if (QUOTA_CODES.includes(code)) return { type: 'status-page', kind: 'quota', code, refreshSession: false };
      return { type: 'notify', code, refetch: false };
    case 503:
      return { type: 'notify', code, refetch: false };
    default:
      // 500 và mọi mã chưa lường trước — kèm mã tham chiếu nếu có (MSG-50/59)
      return { type: 'notify', code: error.status >= 500 ? fallback : code, refetch: false };
  }
}
