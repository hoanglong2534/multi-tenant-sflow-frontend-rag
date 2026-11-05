/**
 * Bộ chặn phản hồi — chỗ duy nhất chuẩn hoá lỗi HTTP thành AppError.
 * Không điều hướng, không hiển thị gì: việc đó thuộc errorHandler (một chỗ xử lý) và notifier (một chỗ hiển thị).
 */
import { isAxiosError, type AxiosInstance } from 'axios';

import { AppError, NETWORK_ERROR_STATUS, type ApiResponse, type EndpointCode } from './envelope';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Mã điểm cuối dạng `EP-xx-yy` — gắn vào AppError để gỡ lỗi và nhận ra điểm cuối đăng nhập. */
    sflowEndpoint?: EndpointCode;
  }
}

function isEnvelope(body: unknown): body is ApiResponse<unknown> {
  return typeof body === 'object' && body !== null && 'success' in body && 'error' in body;
}

/**
 * Lấy thân phản hồi lỗi ở dạng đọc được. Điểm cuối tải tệp gọi với `responseType: 'blob'`, nên khung lỗi JSON của nó
 * nằm trong một Blob — đọc Blob ra thành đối tượng; các trường hợp khác trả nguyên.
 */
async function readBody(data: unknown): Promise<unknown> {
  const isJsonBlob = typeof Blob !== 'undefined' && data instanceof Blob && data.type.includes('json');
  if (!isJsonBlob) {
    return data;
  }
  try {
    return JSON.parse(await data.text()) as unknown;
  } catch {
    // JSON hỏng thì coi như không có khung phản hồi — bên dưới dùng mã lỗi chung, không lộ nội dung thô
    return null;
  }
}

function parseRetryAfter(raw: unknown): number | null {
  const seconds = Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** Gắn bộ chặn phản hồi vào thực thể Axios. */
export function attachResponseInterceptor(client: AxiosInstance): void {
  client.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (!isAxiosError(error)) return Promise.reject(error);
      const endpoint = error.config?.sflowEndpoint ?? null;
      // Lệnh GET là đọc ("Không tải được dữ liệu"), lệnh khác là ghi ("Đã xảy ra lỗi hệ thống") — hộp lỗi tại chỗ của biểu
      // mẫu hiện thẳng mã này, nên gửi biểu mẫu lỗi không được báo nhầm là "không tải được dữ liệu"
      const isRead = (error.config?.method ?? 'get').toLowerCase() === 'get';
      const fallbackCode = isRead ? 'MSG-50' : 'MSG-59';

      // Không có phản hồi: mất mạng, máy chủ không chạy, hết thời gian chờ — câu chung tuỳ thao tác đọc hay ghi
      if (!error.response) {
        return Promise.reject(new AppError({ status: NETWORK_ERROR_STATUS, code: fallbackCode, endpoint }));
      }

      const { status, headers } = error.response;
      const data = await readBody(error.response.data);
      const body = isEnvelope(data) ? data.error : null;
      return Promise.reject(
        new AppError({
          status,
          // Máy chủ không trả khung phản hồi (lỗi của proxy, trang lỗi HTML) → mã chung, không lộ nội dung thô
          code: body?.code ?? (status >= 500 ? 'MSG-59' : fallbackCode),
          endpoint,
          serverMessage: body?.message ?? null,
          serverAction: body?.action ?? null,
          fields: body?.fields ?? [],
          reference: body?.reference ?? null,
          retryAfterSec: parseRetryAfter(headers['retry-after']),
        }),
      );
    },
  );
}
