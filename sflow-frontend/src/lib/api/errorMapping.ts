/**
 * Ánh xạ lỗi — chỗ duy nhất quyết định "lỗi này thì làm gì" (báo tại chỗ, chuyển trang, kết thúc phiên…).
 * Hàm thuần: không điều hướng, không hiển thị. errorHandler.ts thực thi quyết định; notifier hiển thị.
 * Phân nhánh theo mã HTTP và theo mã thông báo trong lỗi, không chỉ theo HTTP.
 */
import type { MsgCode } from '@/config/messages';

import { type AppError, NETWORK_ERROR_STATUS } from './envelope';

/** Thao tác đang làm là đọc hay ghi — quyết định câu báo chung "Không tải được dữ liệu" hay "Thao tác chưa thực hiện được". */
export type Operation = 'read' | 'write';

/** 7 biến thể của trang Trạng thái hệ thống: không có quyền, mô-đun ngoài gói, không tìm thấy, vượt hạn mức, doanh nghiệp bị khoá, đã bị xoá, lỗi máy chủ. */
export const STATUS_KINDS = ['forbidden', 'module', 'not-found', 'quota', 'tenant-locked', 'gone', 'server-error'] as const;
/** Một biến thể của trang Trạng thái hệ thống. */
export type StatusKind = (typeof STATUS_KINDS)[number];

/** Việc cần làm với một lỗi — errorHandler đọc `type` để làm đúng việc. */
export type ErrorAction =
  /** 401 ngoài điểm cuối đăng nhập: xoá phiên, về trang đăng nhập báo "phiên đã hết hạn", nhớ màn đang dở để quay lại. */
  | { type: 'session-expired' }
  /** Tài khoản bị khoá giữa phiên: kết thúc phiên, về trang đăng nhập kèm lý do. */
  | { type: 'session-ended'; code: MsgCode }
  /** Chuyển sang trang Trạng thái hệ thống đúng biến thể; 403 bất ngờ thì nạp lại tập quyền của người dùng. */
  | { type: 'status-page'; kind: StatusKind; code: MsgCode; refreshSession: boolean }
  /** Hiện thông báo; `refetch` = tải lại dữ liệu sau 409 */
  | { type: 'notify'; code: MsgCode; refetch: boolean }
  /** 400 có `fields` — đánh dấu từng ô; trang có biểu mẫu tự xử lý qua useServerFieldErrors */
  | { type: 'fields'; code: MsgCode }
  /** 429 thao tác quá nhanh — ở lại màn hiện tại, đếm ngược theo tiêu đề Retry-After. */
  | { type: 'rate-limited'; code: MsgCode; seconds: number }
  /** Lỗi ở điểm cuối đăng nhập — trang đăng nhập tự báo tại chỗ, không chuyển trang. */
  | { type: 'inline'; code: MsgCode };

const TENANT_STATE_CODES: readonly MsgCode[] = ['MSG-13', 'MSG-14', 'MSG-15', 'MSG-18'];
const QUOTA_CODES: readonly MsgCode[] = ['MSG-40', 'MSG-41', 'MSG-42', 'MSG-43', 'MSG-44', 'MSG-45', 'MSG-112'];

/**
 * Mã thông báo được phép hiển thị: mã máy chủ nếu có trong kho câu báo, không thì câu chung theo thao tác đọc hay ghi.
 * Không bao giờ hiển thị mã lạ, vết lỗi hay câu chữ ngoài kho câu báo.
 */
export function displayCodeOf(error: AppError, operation: Operation): MsgCode {
  if (error.code) return error.code;
  return operation === 'read' ? 'MSG-50' : 'MSG-59';
}

/** Quyết định việc cần làm với một lỗi, theo mã HTTP, mã thông báo và thao tác đọc hay ghi. */
export function resolveErrorAction(error: AppError, operation: Operation): ErrorAction {
  const fallback: MsgCode = operation === 'read' ? 'MSG-50' : 'MSG-59';

  // Không có phản hồi: mất mạng hoặc máy chủ không chạy
  if (error.status === NETWORK_ERROR_STATUS) return { type: 'notify', code: fallback, refetch: false };

  const code = displayCodeOf(error, operation);

  if (error.status === 429 && code === 'MSG-17') {
    return { type: 'rate-limited', code, seconds: error.retryAfterSec ?? 60 };
  }
  // Điểm cuối đăng nhập: mọi lỗi (sai mật khẩu, bị khoá, doanh nghiệp tạm dừng…) báo tại chỗ trên trang đăng nhập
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
      // Đọc một đối tượng không thấy → trang "không tìm thấy"; thao tác trên đối tượng đã mất → báo tại chỗ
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
      // 500 và mọi mã chưa lường trước — câu chung theo đọc/ghi, kèm mã tham chiếu nếu có
      return { type: 'notify', code: error.status >= 500 ? fallback : code, refetch: false };
  }
}
