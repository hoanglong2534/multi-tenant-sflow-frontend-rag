/**
 * Gọi HTTP có kiểu — MỌI bộ điều hợp HTTP (*HttpApi.ts) đi qua đây, không ai tự dựng lời gọi Axios (kế hoạch base §2.1).
 * Trả thẳng phần `data` của envelope; danh sách phân trang dùng `getPage` để nhận cả `meta`.
 */
import type { AxiosRequestConfig } from 'axios';

import { apiClient } from './client';
import { filenameFromDisposition, type DownloadedFile } from './download';
import type { ApiResponse, EndpointCode, PageMeta } from './envelope';
import type { Page } from './pagination';

type Config = Omit<AxiosRequestConfig, 'url' | 'method' | 'data' | 'sflowEndpoint'>;

async function request<T>(endpoint: EndpointCode, config: AxiosRequestConfig): Promise<ApiResponse<T>> {
  const response = await apiClient.request<ApiResponse<T>>({ ...config, sflowEndpoint: endpoint });
  return response.data;
}

export const http = {
  async get<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<T> {
    return (await request<T>(endpoint, { ...config, url, method: 'GET' })).data;
  },
  async getPage<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<Page<T>> {
    const body = await request<T[]>(endpoint, { ...config, url, method: 'GET' });
    return { items: body.data, meta: body.meta as PageMeta };
  },
  async post<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    return (await request<T>(endpoint, { ...config, url, method: 'POST', data: body })).data;
  },
  async put<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    return (await request<T>(endpoint, { ...config, url, method: 'PUT', data: body })).data;
  },
  async patch<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    return (await request<T>(endpoint, { ...config, url, method: 'PATCH', data: body })).data;
  },
  async delete<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<T> {
    return (await request<T>(endpoint, { ...config, url, method: 'DELETE' })).data;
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
