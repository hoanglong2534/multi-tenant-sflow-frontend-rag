/**
 * Kiểu và hàm dựng tham số phân trang, sắp xếp, tìm kiếm — dùng chung cho mọi màn danh sách. Phân trang luôn làm ở máy chủ.
 */
import type { PageMeta } from './envelope';

/** Một trang dữ liệu: các dòng của trang và thông tin phân trang. */
export interface Page<T> {
  /** Các dòng của trang hiện tại. */
  items: T[];
  /** Thông tin phân trang. */
  meta: PageMeta;
}

/** Tham số truy vấn danh sách gửi lên máy chủ. */
export interface PageQuery {
  /** Đếm từ 0 */
  page?: number;
  /** 1–100; giao diện dùng 20 · 50 · 100 */
  size?: number;
  /** `truong,asc` hoặc `truong,desc` — chỉ trường trong danh sách cho phép của từng điểm cuối */
  sort?: string[];
  /** Tìm trên mã và tên, không phân biệt hoa thường và dấu */
  q?: string;
}

/** Các cỡ trang người dùng chọn được. */
export const PAGE_SIZES = [20, 50, 100] as const;
/** Cỡ trang mặc định. */
export const DEFAULT_PAGE_SIZE = 20;

/** Thêm bộ lọc vào tham số truy vấn; nhiều giá trị viết lặp, giá trị rỗng hoặc `undefined` thì bỏ. */
function appendFilters(params: URLSearchParams, filters: Record<string, string | string[] | undefined>): void {
  Object.entries(filters).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else if (value !== undefined && value !== '') params.set(key, value);
  });
}

/** Dựng tham số truy vấn; bộ lọc nhiều giá trị viết lặp, ví dụ `status=A&status=B`. */
export function toPageParams(query: PageQuery, filters: Record<string, string | string[] | undefined> = {}) {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 0));
  params.set('size', String(query.size ?? DEFAULT_PAGE_SIZE));
  query.sort?.forEach((sort) => params.append('sort', sort));
  if (query.q?.trim()) params.set('q', query.q.trim());
  appendFilters(params, filters);
  return params;
}

/** Dựng tham số truy vấn cho điểm cuối không phân trang (báo cáo); nhiều giá trị viết lặp như `toPageParams`. */
export function toFilterParams(filters: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  appendFilters(params, filters);
  return params;
}
