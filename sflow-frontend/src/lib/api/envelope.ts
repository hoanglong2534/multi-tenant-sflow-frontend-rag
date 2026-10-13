/**
 * Khung phản hồi bốn khoá (04 §6.3.1, 07 §1.3) và lỗi đã chuẩn hoá của ứng dụng.
 * Cả đường HTTP (responseInterceptor) lẫn đường mock đều ném ĐÚNG một kiểu AppError,
 * nên errorMapping không phân biệt nguồn.
 */
import { isMsgCode, type MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

export interface PageMeta {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  sort: string | null;
}

export interface ApiFieldError {
  /** Tên trường camelCase của thân yêu cầu, hoặc form_fields.field_key với dữ liệu đơn (07 §1.3) */
  key: string;
  message: string;
}

export interface ApiErrorBody {
  code: string;
  message: string | null;
  action: string | null;
  fields: ApiFieldError[];
  /** Mã tham chiếu 8 ký tự — chỉ có ở lỗi 500 (07 §1.3) */
  reference?: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta: PageMeta | null;
  error: ApiErrorBody | null;
}

/** Mã điểm cuối theo 07 §2 — chỉ để gỡ lỗi và để nhận ra điểm cuối đăng nhập; không bao giờ hiển thị */
export type EndpointCode = `EP-${string}`;

/** Điểm cuối đăng nhập — 401 ở đây là MSG-10, bộ chặn KHÔNG điều hướng (07 §1.4) */
export const LOGIN_ENDPOINTS: readonly EndpointCode[] = ['EP-04-01', 'EP-04-09'];

/** Mã HTTP 0 = không có phản hồi (mất mạng, máy chủ không chạy) */
export const NETWORK_ERROR_STATUS = 0;

interface AppErrorInit {
  status: number;
  code: string;
  endpoint?: EndpointCode | null;
  serverMessage?: string | null;
  serverAction?: string | null;
  fields?: ApiFieldError[];
  reference?: string | null;
  retryAfterSec?: number | null;
  params?: MessageParams;
}

/**
 * Lỗi duy nhất mà tầng trên nhìn thấy. `code` luôn là một MSG-* có thật (04 §6.3.3 quy tắc 2);
 * mã lạ từ máy chủ bị thay bằng MSG-50 hoặc MSG-59 ở errorMapping, không bao giờ hiển thị thô (NFR-27).
 */
export class AppError extends Error {
  readonly status: number;
  /** Mã MSG-* đã kiểm, hoặc null nếu máy chủ trả mã không có trong 02 §15 */
  readonly code: MsgCode | null;
  readonly rawCode: string;
  readonly endpoint: EndpointCode | null;
  /** Câu máy chủ đã điền tham số theo Accept-Language — ưu tiên hiển thị khi có (07 §1.3) */
  readonly serverMessage: string | null;
  readonly serverAction: string | null;
  readonly fields: ApiFieldError[];
  readonly reference: string | null;
  readonly retryAfterSec: number | null;
  /** Tham số để tự điền mẫu câu phía trình duyệt khi không có serverMessage (mock, lỗi mạng) */
  readonly params: MessageParams;

  constructor(init: AppErrorInit) {
    // message chỉ phục vụ gỡ lỗi — giao diện KHÔNG BAO GIỜ hiển thị nó
    super(`${init.endpoint ?? 'EP-?'} ${init.status} ${init.code}`);
    this.name = 'AppError';
    this.status = init.status;
    this.rawCode = init.code;
    this.code = isMsgCode(init.code) ? init.code : null;
    this.endpoint = init.endpoint ?? null;
    this.serverMessage = init.serverMessage ?? null;
    this.serverAction = init.serverAction ?? null;
    this.fields = init.fields ?? [];
    this.reference = init.reference ?? null;
    this.retryAfterSec = init.retryAfterSec ?? null;
    this.params = init.params ?? {};
  }

  get isLoginEndpoint(): boolean {
    return this.endpoint !== null && LOGIN_ENDPOINTS.includes(this.endpoint);
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
