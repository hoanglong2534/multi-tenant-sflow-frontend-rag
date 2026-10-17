/**
 * Trang, cỡ trang và bộ lọc của một màn danh sách nằm TRÊN ĐỊA CHỈ trang: mở một bản ghi rồi quay lại vẫn giữ bộ lọc
 * và trang; gửi đường dẫn cho đồng nghiệp là thấy đúng kết quả.
 * Giá trị bằng mặc định thì không ghi lên địa chỉ. `page` trên địa chỉ đếm từ 1 cho người đọc; hook trả ra đếm từ 0 như máy chủ.
 */
import { useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from '@/lib/api/pagination';

/** Kiểu một bộ lọc: `text` một giá trị · `list` nhiều giá trị, ghi lặp khoá trên địa chỉ (`action=A&action=B`). */
export type FilterKind = 'text' | 'list';

/**
 * Khai báo các bộ lọc của một màn: tên bộ lọc → kiểu.
 * Ví dụ: `{ type: 'list', read: 'text' }`.
 */
export type FilterSchema = Record<string, FilterKind>;

/**
 * Giá trị đọc được của từng bộ lọc, suy ra từ khai báo: bộ lọc `list` cho mảng chuỗi, bộ lọc `text` cho một chuỗi
 * hoặc `undefined`. Ví dụ `{ type: 'list', read: 'text' }` → `{ type: string[]; read: string | undefined }`.
 */
export type FilterValues<S extends FilterSchema> = {
  [K in keyof S]: S[K] extends 'list' ? string[] : string | undefined;
};

/** Tuỳ chọn của `useTableParams`. */
interface TableParamsOptions<S extends FilterSchema> {
  /** Giá trị khi địa chỉ chưa có khoá đó — ví dụ khoảng 7 ngày gần nhất của màn nhật ký. Truyền đối tượng ổn định (useMemo). */
  defaults?: Partial<FilterValues<S>>;
}

/** Đọc chỉ số trang từ địa chỉ: trên địa chỉ đếm từ 1, trả về đếm từ 0; giá trị sai thì về trang đầu. */
function readPageIndex(params: URLSearchParams): number {
  const pageOnUrl = Number.parseInt(params.get('page') ?? '1', 10);
  if (Number.isNaN(pageOnUrl) || pageOnUrl < 1) {
    return 0;
  }
  return pageOnUrl - 1;
}

/** Đọc cỡ trang từ địa chỉ; chỉ nhận 20 · 50 · 100, giá trị khác thì dùng mặc định. */
function readPageSize(params: URLSearchParams): number {
  const sizeOnUrl = Number.parseInt(params.get('size') ?? '', 10);
  const isAllowed = (PAGE_SIZES as readonly number[]).includes(sizeOnUrl);
  return isAllowed ? sizeOnUrl : DEFAULT_PAGE_SIZE;
}

/**
 * Đọc và ghi trang, cỡ trang, bộ lọc của màn danh sách trên địa chỉ trang.
 * @param schema khai báo bộ lọc — đặt thành hằng ngoài thành phần để không đổi mỗi lần vẽ.
 */
export function useTableParams<S extends FilterSchema>(schema: S, options: TableParamsOptions<S> = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { defaults } = options;

  const page = readPageIndex(searchParams);
  const size = readPageSize(searchParams);

  const filters = useMemo(() => {
    const values: Record<string, string | string[] | undefined> = {};
    for (const [key, kind] of Object.entries(schema)) {
      const fallback = defaults?.[key as keyof S];
      if (kind === 'list') {
        const fromUrl = searchParams.getAll(key).filter(Boolean);
        values[key] = fromUrl.length > 0 ? fromUrl : ((fallback as string[] | undefined) ?? []);
      } else {
        values[key] = searchParams.get(key) ?? (fallback as string | undefined);
      }
    }
    return values as FilterValues<S>;
  }, [schema, defaults, searchParams]);

  // Bản địa chỉ mới nhất đã ghi. Hàm cập nhật của React Router 6 đọc địa chỉ của lần vẽ trước — đổi hai bộ lọc liên tiếp
  // trước khi trang kịp vẽ lại thì lần sau ghi đè mất thay đổi của lần trước. Giữ bản đã ghi ở đây để lần sau dựa vào nó;
  // khi trang vẽ lại với địa chỉ khác (người dùng bấm Quay lại, mở liên kết) thì lấy theo địa chỉ thật.
  const latestRef = useRef(searchParams);
  const seenRef = useRef(searchParams.toString());
  if (searchParams.toString() !== seenRef.current) {
    seenRef.current = searchParams.toString();
    latestRef.current = searchParams;
  }

  /** Sửa địa chỉ bằng `replace` — đổi bộ lọc không tạo thêm mục lịch sử cho nút Quay lại */
  const updateUrl = useCallback(
    (change: (next: URLSearchParams) => void) => {
      const next = new URLSearchParams(latestRef.current);
      change(next);
      latestRef.current = next;
      setSearchParams(next, { replace: true });
    },
    [setSearchParams],
  );

  /** Chuyển trang (đếm từ 0); truyền `nextSize` khi người dùng đổi cỡ trang. */
  const setPage = useCallback(
    (nextPage: number, nextSize?: number) =>
      updateUrl((next) => {
        if (nextPage > 0) {
          next.set('page', String(nextPage + 1));
        } else {
          next.delete('page');
        }
        if (nextSize === undefined) {
          return;
        }
        if (nextSize === DEFAULT_PAGE_SIZE) {
          next.delete('size');
        } else {
          next.set('size', String(nextSize));
        }
      }),
    [updateUrl],
  );

  /** Đổi một hoặc vài bộ lọc và về trang đầu. Giá trị `undefined` hoặc mảng rỗng = bỏ lọc khoá đó (về mặc định). */
  const setFilters = useCallback(
    (patch: Partial<FilterValues<S>>) =>
      updateUrl((next) => {
        next.delete('page');
        for (const [key, value] of Object.entries(patch)) {
          next.delete(key);
          if (Array.isArray(value)) {
            value.forEach((item) => next.append(key, String(item)));
          } else if (value !== undefined && value !== '') {
            next.set(key, String(value));
          }
        }
      }),
    [updateUrl],
  );

  /** Bỏ mọi bộ lọc của màn và về trang đầu. */
  const clearFilters = useCallback(
    () =>
      updateUrl((next) => {
        next.delete('page');
        Object.keys(schema).forEach((key) => next.delete(key));
      }),
    [updateUrl, schema],
  );

  /** `true` khi bộ lọc này đang do người dùng đặt (có trên địa chỉ), không phải giá trị mặc định. */
  const isSet = useCallback((key: keyof S & string) => searchParams.has(key), [searchParams]);

  /** `true` khi có ít nhất một bộ lọc khác mặc định — để hiện chip "Đang lọc" và câu "rỗng do bộ lọc". */
  const isFiltered = Object.keys(schema).some((key) => searchParams.has(key));

  return { page, size, filters, setPage, setFilters, clearFilters, isSet, isFiltered };
}
