/**
 * Khung phản hồi chung của API (bốn khoá `success`, `data`, `meta`, `error`) và lỗi đã chuẩn hoá AppError.
 * Cả đường HTTP (responseInterceptor) lẫn đường mock đều ném ĐÚNG một kiểu AppError,
 * nên errorMapping không phân biệt nguồn.
 */
import { isMsgCode, type MsgCode } from '@/config/messages';
import type { MessageParams } from '@/types/common';

/** Thông tin phân trang máy chủ trả kèm một danh sách. */
export interface PageMeta {
  /** Trang hiện tại, đếm từ 0. */
  page: number;
  /** Số dòng mỗi trang. */
  size: number;
  /** Tổng số bản ghi khớp bộ lọc. */
  totalElements: number;
  /** Tổng số trang. */
  totalPages: number;
  /** Cách sắp xếp đang áp, dạng `truong,asc`; `null` khi theo mặc định. */
  sort: string | null;
}

/** Lỗi của một trường nhập liệu. */
interface ApiFieldError {
  /** Tên trường trong thân yêu cầu (camelCase), hoặc khoá trường của mẫu đơn khi gửi dữ liệu đơn. */
  key: string;
  /** Câu báo lỗi của trường. */
  message: string;
}

/** Phần `error` của phản hồi khi thất bại. */
export interface ApiErrorBody {
  /** Mã thông báo, dạng `MSG-xx`. */
  code: string;
  /** Câu báo máy chủ đã điền tham số; `null` khi không có. */
  message: string | null;
  /** Gợi ý việc người dùng nên làm tiếp; `null` khi không có. */
  action: string | null;
  /** Lỗi từng trường; rỗng khi lỗi không gắn với trường nào. */
  fields: ApiFieldError[];
  /** Mã tham chiếu 8 ký tự để tra nhật ký máy chủ — chỉ có ở lỗi 500. */
  reference?: string | null;
}

/** Khung phản hồi chung của mọi điểm cuối. */
export interface ApiResponse<T> {
  /** `true` khi thành công. */
  success: boolean;
  /** Dữ liệu trả về. */
  data: T;
  /** Thông tin phân trang — chỉ có ở danh sách. */
  meta: PageMeta | null;
  /** Chi tiết lỗi — chỉ có khi thất bại. */
  error: ApiErrorBody | null;
}

/** Mã điểm cuối dạng `EP-xx-yy` — chỉ để gỡ lỗi và để nhận ra điểm cuối đăng nhập; không bao giờ hiển thị. */
export type EndpointCode = `EP-${string}`;

/** Hai điểm cuối đăng nhập (nền tảng, doanh nghiệp). Lỗi 401 ở đây là "sai tên đăng nhập hoặc mật khẩu", báo ngay tại form, không chuyển trang. */
const LOGIN_ENDPOINTS: readonly EndpointCode[] = ['EP-04-01', 'EP-04-09'];

/** Mã HTTP 0 = không có phản hồi (mất mạng, máy chủ không chạy) */
export const NETWORK_ERROR_STATUS = 0;
/**
 * Mã HTTP gán cho phản hồi "thành công" nhưng thiếu phần giao diện bắt buộc phải có (máy chủ trả khác kiểu đã thống nhất).
 * Dùng 502 như một cổng nhận về phản hồi hỏng: bộ xử lý chung coi là lỗi máy chủ, báo "Không tải được dữ liệu".
 */
export const INVALID_RESPONSE_STATUS = 502;

/** Dữ liệu dựng một lỗi đã chuẩn hoá. */
interface AppErrorInit {
  /** Mã HTTP; 0 = không có phản hồi. */
  status: number;
  /** Mã câu báo máy chủ trả (hoặc giao diện tự chọn khi máy chủ không trả). */
  code: string;
  /** Mã điểm cuối gây lỗi — để ghi nhật ký, gỡ lỗi. */
  endpoint?: EndpointCode | null;
  /** Câu báo máy chủ đã dựng sẵn theo ngôn ngữ người dùng. */
  serverMessage?: string | null;
  /** Gợi ý việc cần làm máy chủ gửi kèm. */
  serverAction?: string | null;
  /** Lỗi theo từng ô của biểu mẫu. */
  fields?: ApiFieldError[];
  /** Mã tham chiếu của lỗi máy chủ, để báo bộ phận hỗ trợ. */
  reference?: string | null;
  /** Số giây phải chờ trước khi thử lại (khi gọi quá nhiều lần). */
  retryAfterSec?: number | null;
  /** Tham số điền vào câu báo. */
  params?: MessageParams;
}

/**
 * Lỗi duy nhất mà tầng trên nhìn thấy. `code` luôn là một mã thông báo có thật trong kho câu báo;
 * mã lạ từ máy chủ bị errorMapping thay bằng câu chung "không tải được" / "chưa thực hiện được", không bao giờ hiện thô.
 */
export class AppError extends Error {
  readonly status: number;
  /** Mã thông báo đã kiểm có trong kho câu báo; `null` khi máy chủ trả mã lạ. */
  readonly code: MsgCode | null;
  readonly rawCode: string;
  readonly endpoint: EndpointCode | null;
  /** Câu máy chủ đã điền tham số theo ngôn ngữ người dùng — ưu tiên hiển thị khi có. */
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

/** Kiểm một lỗi có phải AppError đã chuẩn hoá không. */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
