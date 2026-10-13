/**
 * Bộ chặn phản hồi (04 §5.4) — chỗ DUY NHẤT chuẩn hoá lỗi HTTP thành AppError.
 * Không điều hướng, không hiển thị gì: việc đó thuộc errorHandler (một chỗ xử lý) và notifier (một chỗ hiển thị).
 */
import { isAxiosError, type AxiosInstance } from 'axios';

import { AppError, NETWORK_ERROR_STATUS, type ApiResponse, type EndpointCode } from './envelope';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Mã điểm cuối 07 §2 — gắn vào AppError để gỡ lỗi và nhận ra điểm cuối đăng nhập */
    sflowEndpoint?: EndpointCode;
  }
}

function isEnvelope(body: unknown): body is ApiResponse<unknown> {
  return typeof body === 'object' && body !== null && 'success' in body && 'error' in body;
}

function parseRetryAfter(raw: unknown): number | null {
  const seconds = Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function attachResponseInterceptor(client: AxiosInstance): void {
  client.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
      if (!isAxiosError(error)) return Promise.reject(error);
      const endpoint = error.config?.sflowEndpoint ?? null;

      // Không có phản hồi: mất mạng, máy chủ không chạy, hết thời gian chờ — MSG-50/59 tuỳ thao tác đọc hay ghi
      if (!error.response) {
        return Promise.reject(new AppError({ status: NETWORK_ERROR_STATUS, code: 'MSG-50', endpoint }));
      }

      const { status, data, headers } = error.response;
      const body = isEnvelope(data) ? data.error : null;
      return Promise.reject(
        new AppError({
          status,
          // Máy chủ không trả envelope (lỗi của proxy, trang lỗi HTML) → mã chung, không lộ nội dung thô (NFR-27)
          code: body?.code ?? (status >= 500 ? 'MSG-59' : 'MSG-50'),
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
