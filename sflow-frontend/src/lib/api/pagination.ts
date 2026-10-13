/**
 * Phân trang, sắp xếp, tìm kiếm theo 07 §1.5 — dùng chung cho 26 màn danh sách. Phân trang LUÔN ở máy chủ (NFR-04).
 */
import type { PageMeta } from './envelope';

export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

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

export const PAGE_SIZES = [20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

/** Dựng tham số truy vấn; bộ lọc nhiều giá trị viết lặp `status=A&status=B` (07 §1.5) */
export function toPageParams(query: PageQuery, filters: Record<string, string | string[] | undefined> = {}) {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 0));
  params.set('size', String(query.size ?? DEFAULT_PAGE_SIZE));
  query.sort?.forEach((sort) => params.append('sort', sort));
  if (query.q?.trim()) params.set('q', query.q.trim());
  Object.entries(filters).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else if (value !== undefined && value !== '') params.set(key, value);
  });
  return params;
}
