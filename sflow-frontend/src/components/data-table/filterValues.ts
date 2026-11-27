/**
 * Đọc giá trị bộ lọc dạng danh sách trên địa chỉ trang (`useTableParams` trả mảng chuỗi) thành kiểu trang dùng được:
 * danh sách khoá số, danh sách giá trị liệt kê. Giá trị gõ sai trên địa chỉ bị bỏ thay vì làm hỏng lời gọi máy chủ.
 */

/** Danh sách khoá số; giá trị không phải số nguyên thì bỏ. */
export function toIds(values: string[]): number[] {
  return values.map((value) => Number.parseInt(value, 10)).filter((value) => Number.isInteger(value));
}

/**
 * Chỉ giữ các giá trị có trong danh sách cho phép — giá trị lạ trên địa chỉ coi như không lọc.
 * Ví dụ `pickAllowed(['ACTIVE', 'abc'], USER_STATUSES)` → `['ACTIVE']`.
 */
export function pickAllowed<T extends string>(values: string[], allowed: readonly T[]): T[] {
  return values.filter((value): value is T => (allowed as readonly string[]).includes(value));
}
