/**
 * Gọi HTTP có kiểu — mọi bộ điều hợp HTTP (*HttpApi.ts) đi qua đây, không ai tự dựng lời gọi Axios.
 * Trả thẳng phần `data` của envelope; danh sách phân trang dùng `getPage` để nhận cả `meta`.
 */
import type { AxiosRequestConfig } from 'axios';

import { apiClient } from './client';
import { filenameFromDisposition, type DownloadedFile } from './download';
import { AppError, INVALID_RESPONSE_STATUS, type ApiResponse, type EndpointCode, type PageMeta } from './envelope';
import type { Page } from './pagination';

/** Tuỳ chọn thêm cho một lời gọi (tham số truy vấn, header…) — đường dẫn, phương thức, thân do từng hàm tự đặt. */
type Config = Omit<AxiosRequestConfig, 'url' | 'method' | 'data' | 'sflowEndpoint'>;

/** Trang mà máy chủ bọc thêm một lớp: `data` là `{ data: [...], meta }` thay vì mảng. */
interface NestedPage<T> {
  data: T[] | null;
  meta: PageMeta | null;
}

/** Nhận ra trang bị bọc hai lớp. */
function isNestedPage<T>(data: T[] | NestedPage<T> | null): data is NestedPage<T> {
  return data !== null && !Array.isArray(data) && typeof data === 'object' && 'data' in data;
}

/** Lỗi "phản hồi không đúng khuôn" — trang hiện câu "Không tải được dữ liệu" tại chỗ thay vì sập. */
function invalidResponse(endpoint: EndpointCode): AppError {
  return new AppError({ status: INVALID_RESPONSE_STATUS, code: 'MSG-50', endpoint });
}

/**
 * Đưa phần `data` + `meta` của một danh sách về dạng trang chuẩn. Chịu được ba cách máy chủ trả khác tài liệu API:
 * trang bọc hai lớp, `data` rỗng (`null`) khi không có dòng nào, và thiếu `meta` (EP-03-08).
 * `data` là đối tượng khác (ví dụ `{ positions: [...] }`) thì báo lỗi tải — coi là danh sách rỗng sẽ làm trang
 * hiện "chưa có dữ liệu" trong khi máy chủ có trả dòng.
 */
function normalizePage<T>(endpoint: EndpointCode, data: T[] | NestedPage<T> | null, meta: PageMeta | null): Page<T> {
  const inner = isNestedPage(data) ? data : { data, meta };
  if (inner.data !== null && inner.data !== undefined && !Array.isArray(inner.data)) {
    throw invalidResponse(endpoint);
  }
  const items = inner.data ?? [];
  const pageMeta = inner.meta ?? meta;
  if (pageMeta) {
    return { items, meta: pageMeta };
  }
  const fallbackMeta: PageMeta = { page: 0, size: items.length, totalElements: items.length, totalPages: 1, sort: null };
  return { items, meta: fallbackMeta };
}

/**
 * Gửi yêu cầu và trả nguyên envelope; gắn mã điểm cuối để lỗi biết từ đâu ra.
 * Thân phản hồi không đọc được thành JSON (Axios khi đó trả nguyên chuỗi, không báo lỗi) thì báo lỗi tải —
 * không thì `data` thành `undefined` và trang hiện "chưa có dữ liệu" sai sự thật. Thân rỗng (204) vẫn cho qua.
 */
async function request<T>(endpoint: EndpointCode, config: AxiosRequestConfig): Promise<ApiResponse<T>> {
  const response = await apiClient.request<ApiResponse<T> | string>({ ...config, sflowEndpoint: endpoint });
  const body = response.data;
  if (typeof body === 'string') {
    if (body.trim() !== '') throw invalidResponse(endpoint);
    return { success: true, data: undefined as T, meta: null, error: null };
  }
  return body;
}

/** Bộ hàm gọi API có kiểu. `endpoint` là mã điểm cuối dạng `EP-xx-yy`, chỉ để gỡ lỗi và xử lý lỗi. */
export const http = {
  /** GET, trả phần `data`. */
  async get<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<T> {
    const envelope = await request<T>(endpoint, { ...config, url, method: 'GET' });
    return envelope.data;
  },

  /** GET danh sách phân trang, trả cả dòng lẫn `meta` (trang, cỡ trang, tổng số). */
  async getPage<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<Page<T>> {
    const envelope = await request<T[] | NestedPage<T> | null>(endpoint, { ...config, url, method: 'GET' });
    return normalizePage(endpoint, envelope.data, envelope.meta);
  },

  /**
   * GET một danh sách không phân trang (mảng). Máy chủ trả khác mảng thì báo lỗi tải thay vì để trang gọi `.map` rồi sập;
   * `data: null` coi là danh sách rỗng.
   */
  async getList<T>(endpoint: EndpointCode, url: string, config?: Config): Promise<T[]> {
    const envelope = await request<T[] | null>(endpoint, { ...config, url, method: 'GET' });
    if (envelope.data === null || envelope.data === undefined) return [];
    if (!Array.isArray(envelope.data)) throw invalidResponse(endpoint);
    return envelope.data;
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
   * DELETE, trả phần `data` (xoá thành công trả 200 với `data: null`).
   * @param body thân yêu cầu — vài điểm cuối xoá cần xác nhận, ví dụ xoá dữ liệu doanh nghiệp gửi mã gõ lại và lý do.
   */
  async delete<T>(endpoint: EndpointCode, url: string, body?: unknown, config?: Config): Promise<T> {
    const envelope = await request<T>(endpoint, { ...config, url, method: 'DELETE', data: body });
    return envelope.data;
  },

  /**
   * Tải một tệp về bộ nhớ. Khi thành công máy chủ trả thẳng nội dung tệp, không bọc khung phản hồi chung;
   * khi lỗi vẫn là khung phản hồi JSON và đi qua responseInterceptor như mọi lời gọi khác.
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

/** Kiểm một giá trị có phải đối tượng (không phải `null`, không phải mảng) — dùng khi kiểm khuôn phản hồi. */
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Kiểm phản hồi có đủ phần giao diện bắt buộc không; thiếu thì ném lỗi tải thay vì để trang đọc `undefined` rồi sập.
 * Chỉ kiểm phần khung (đối tượng lồng, mảng) — trường lẻ thiếu thì trang tự hiện "—".
 * @param isValid hàm trả `true` khi phản hồi dùng được.
 */
export function requireShape<T>(endpoint: EndpointCode, data: T, isValid: (value: unknown) => boolean): T {
  if (isValid(data)) return data;
  throw invalidResponse(endpoint);
}
