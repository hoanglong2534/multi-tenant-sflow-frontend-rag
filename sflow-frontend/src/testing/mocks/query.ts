/**
 * Phân trang, sắp xếp, tìm kiếm của "máy chủ mock" — đúng quy ước của API thật: `page` đếm từ 0, `size` 1–100 (vượt → 400),
 * chỉ sắp theo trường trong danh sách cho phép (lạ → 400), tìm `q` không phân biệt hoa thường và dấu tiếng Việt.
 */
import type { EndpointCode } from '@/lib/api/envelope';
import { DEFAULT_PAGE_SIZE, type Page } from '@/lib/api/pagination';
import { matchesQuery, normalizeText } from '@/utils/text/search';

import { fail } from './mockServer';

const MAX_PAGE_SIZE = 100;

/** So khớp từ khoá dùng chung với giao diện — xuất lại để các bộ mock chỉ cần import từ query.ts. */
export { matchesQuery, normalizeText };

/** Tham số trang mà điểm cuối nhận. */
export interface PageInput {
  /** Trang muốn lấy, đếm từ 0. */
  page?: number;
  /** Số dòng mỗi trang, 1–100. */
  size?: number;
  /** Cách sắp, mỗi phần tử dạng `truong,asc` hoặc `truong,desc`. */
  sort?: string[];
}

/** Giá trị dùng để so sánh khi sắp xếp. */
type Comparable = string | number | boolean | null;

/** Hàm lấy giá trị để sắp từ một dòng, theo tên trường mà điểm cuối cho phép sắp. */
type SortGetters<T> = Record<string, (row: T) => Comparable>;

/** Dựng hàm so sánh từ một chuỗi `truong,asc|desc`; trường không được phép sắp → 400. */
function buildComparator<T>(endpoint: EndpointCode, spec: string, getters: SortGetters<T>) {
  const [field = '', direction = 'asc'] = spec.split(',');
  const getValue = getters[field];
  if (!getValue || (direction !== 'asc' && direction !== 'desc')) {
    fail(endpoint, 400, 'MSG-58', { params: { n: 1 } });
  }
  const sign = direction === 'desc' ? -1 : 1;
  return (a: T, b: T): number => {
    const left = getValue(a);
    const right = getValue(b);
    if (left === right) return 0;
    // Giá trị rỗng luôn nằm cuối, dù sắp tăng hay giảm
    if (left === null) return 1;
    if (right === null) return -1;
    return left < right ? -sign : sign;
  };
}

/**
 * Sắp các dòng theo danh sách `truong,asc|desc` — so lần lượt từng tiêu chí, tiêu chí trước bằng nhau mới xét tiêu chí sau.
 * Dùng cho trang danh sách (qua `paginate`) và cho xuất tệp (sắp hết mọi dòng, không cắt trang).
 * @param defaultSort cách sắp khi không truyền `sort`; `null` = giữ nguyên thứ tự `rows`.
 * @returns các dòng đã sắp và chuỗi cách sắp đã áp.
 */
export function sortRows<T>(
  endpoint: EndpointCode,
  rows: readonly T[],
  sort: string[] | undefined,
  getters: SortGetters<T>,
  defaultSort: string | null,
): { sorted: T[]; sortSpecs: string[] } {
  let sortSpecs: string[] = [];
  if (sort?.length) {
    sortSpecs = sort;
  } else if (defaultSort) {
    sortSpecs = [defaultSort];
  }
  const comparators = sortSpecs.map((spec) => buildComparator(endpoint, spec, getters));
  const sorted = [...rows];
  if (comparators.length > 0) {
    sorted.sort((a, b) => {
      for (const compare of comparators) {
        const result = compare(a, b);
        if (result !== 0) return result;
      }
      return 0;
    });
  }
  return { sorted, sortSpecs };
}

/**
 * Sắp xếp rồi cắt đúng một trang, trả về `Page<T>` như máy chủ thật.
 * @param getters các trường được phép sắp — ví dụ `{ fullName: (u) => u.fullName }`.
 * @param defaultSort cách sắp khi không truyền `sort`; `null` = giữ nguyên thứ tự `rows`.
 */
export function paginate<T>(
  endpoint: EndpointCode,
  rows: readonly T[],
  input: PageInput,
  getters: SortGetters<T>,
  defaultSort: string | null,
): Page<T> {
  const page = input.page ?? 0;
  const size = input.size ?? DEFAULT_PAGE_SIZE;
  const isValidPage = Number.isInteger(page) && page >= 0;
  const isValidSize = Number.isInteger(size) && size >= 1 && size <= MAX_PAGE_SIZE;
  if (!isValidPage || !isValidSize) {
    fail(endpoint, 400, 'MSG-58', { params: { n: 1 } });
  }

  const { sorted, sortSpecs } = sortRows(endpoint, rows, input.sort, getters, defaultSort);
  const start = page * size;
  return {
    items: sorted.slice(start, start + size),
    meta: {
      page,
      size,
      totalElements: sorted.length,
      totalPages: Math.ceil(sorted.length / size),
      sort: sortSpecs.length > 0 ? sortSpecs.join(';') : null,
    },
  };
}

/** Khoảng tra cứu nhật ký tối đa, tính bằng ngày — 12 tháng của thời hạn giữ nhật ký, lấy năm nhuận cho rộng tay. */
const MAX_LOG_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;
/** Lệch giờ Việt Nam so với UTC — ngày lọc là ngày theo giờ Việt Nam. */
const VIETNAM_OFFSET = '+07:00';

/**
 * Đổi khoảng ngày lọc `yyyy-MM-dd` thành hai mốc UTC [00:00 ngày đầu, 00:00 ngày sau ngày cuối) theo giờ Việt Nam.
 * Khoảng sai (ngày đầu sau ngày cuối, quá 12 tháng) → 400. Dùng cho nhật ký doanh nghiệp và nhật ký nền tảng.
 */
export function toUtcDayRange(endpoint: EndpointCode, from: string, to: string): [string, string] {
  const start = new Date(`${from}T00:00:00${VIETNAM_OFFSET}`);
  const lastDayStart = new Date(`${to}T00:00:00${VIETNAM_OFFSET}`);
  const end = new Date(lastDayStart.getTime() + DAY_MS);
  const days = (end.getTime() - start.getTime()) / DAY_MS;
  const isValid = !Number.isNaN(days) && days >= 1 && days <= MAX_LOG_RANGE_DAYS;
  if (!isValid) {
    fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'to', message: '' }] });
  }
  return [start.toISOString(), end.toISOString()];
}
