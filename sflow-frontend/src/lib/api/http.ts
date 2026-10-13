/**
 * Gọi HTTP có kiểu — MỌI bộ điều hợp HTTP (*HttpApi.ts) đi qua đây, không ai tự dựng lời gọi Axios (kế hoạch base §2.1).
 * Trả thẳng phần `data` của envelope; danh sách phân trang dùng `getPage` để nhận cả `meta`.
 */
import type { AxiosRequestConfig } from 'axios';

import { apiClient } from './client';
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
};
