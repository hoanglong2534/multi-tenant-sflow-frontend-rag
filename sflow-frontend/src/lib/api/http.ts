/**
 * Gọi HTTP có kiểu — MỌI bộ điều hợp HTTP (*HttpApi.ts) đi qua đây, không ai tự dựng lời gọi Axios (kế hoạch base §2.1).
 * Trả thẳng phần `data` của envelope; danh sách phân trang dùng `getPage` để nhận cả `meta`.
 */
import type { AxiosRequestConfig } from 'axios';

import { apiClient } from './client';
import { filenameFromDisposition, type DownloadedFile } from './download';
import type { ApiResponse, EndpointCode, PageMeta } from './envelope';
import type { Page } from './pagination';

/** Tuỳ chọn thêm cho một lời gọi (tham số truy vấn, header…) — đường dẫn, phương thức, thân do từng hàm tự đặt. */
type Config = Omit<AxiosRequestConfig, 'url' | 'method' | 'data' | 'sflowEndpoint'>;

/** Gửi yêu cầu và trả nguyên envelope; gắn mã điểm cuối để lỗi biết từ đâu ra. */
async function request<T>(endpoint: EndpointCode, config: AxiosRequestConfig): Promise<ApiResponse<T>> {
  const response = await apiClient.request<ApiResponse<T>>({ ...config, sflowEndpoint: endpoint });
  return response.data;
}

/** Bộ hàm gọi API có kiểu. `endpoint` là mã điểm cuối của 07 §2 (ví dụ `EP-03-01`), chỉ để gỡ lỗi và xử lý lỗi. */
export const http = {
  /** GET, trả phần `data`. */
  async get<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<T> {
    const envelope = await request<T>(endpoint, { ...config, url, method: 'GET' });
    return envelope.data;
  },

  /** GET danh sách phân trang, trả cả dòng lẫn `meta` (trang, cỡ trang, tổng số). */
  async getPage<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<Page<T>> {
    const envelope = await request<T[]>(endpoint, { ...config, url, method: 'GET' });
    return { items: envelope.data, meta: envelope.meta as PageMeta };
  },

  /** POST kèm thân, trả phần `data`. */
  async post<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    const envelope = await request<T>(endpoint, { ...config, url, method: 'POST', data: body });
    return envelope.data;
  },

  /** PUT kèm thân, trả phần `data`. */
  async put<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    const envelope = await request<T>(endpoint, { ...config, url, method: 'PUT', data: body });
    return envelope.data;
  },

  /** PATCH kèm thân, trả phần `data`. */
  async patch<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    const envelope = await request<T>(endpoint, { ...config, url, method: 'PATCH', data: body });
    return envelope.data;
  },

  /**
   * DELETE, trả phần `data` (07 §1.3: xoá thành công trả 200 với `data: null`).
   * @param body thân yêu cầu — vài điểm cuối xoá cần xác nhận, ví dụ EP-03-17 gửi mã gõ lại và lý do.
   */
  async delete<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    const envelope = await request<T>(endpoint, { ...config, url, method: 'DELETE', data: body });
    return envelope.data;
  },

  /**
   * Tải một tệp về bộ nhớ (07 §1.10). Khi thành công máy chủ trả thẳng nội dung tệp, không bọc envelope;
   * khi lỗi vẫn là envelope JSON và đi qua responseInterceptor như mọi lời gọi khác.
   * @param fallbackName tên tệp dùng khi máy chủ không gửi `Content-Disposition`.
   */
  async download(endpoint: EndpointCode, url: string, fallbackName: string, config?: Config): Promise<DownloadedFile> {
    const response = await apiClient.request<Blob>({
      ...config,
      url,
      method: 'GET',
      responseType: 'blob',
      sflowEndpoint: endpoint,
    });
    const filename = filenameFromDisposition(response.headers['content-disposition'], fallbackName);
    return { blob: response.data, filename };
  },
};
