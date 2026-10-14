/**
 * Định dạng số dùng chung: số đếm, tiền VND (số nguyên — 07 §1.6), dung lượng tệp.
 */
import type { Language } from '@/types/enums';

import { intlLocale } from './locale';

const BYTES_PER_UNIT = 1024;
const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/**
 * Hiện số theo ngôn ngữ giao diện, ví dụ `1.248` (tiếng Việt) hoặc `1,248` (tiếng Anh).
 * @param fractionDigits số chữ số thập phân tối đa, mặc định 0 (số nguyên).
 */
export function formatNumber(value: number, language: Language, fractionDigits = 0): string {
  return new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: fractionDigits }).format(value);
}

/** Hiện số tiền VND, ví dụ `4.500.000 ₫`. */
export function formatVnd(amount: number, language: Language): string {
  const formatter = new Intl.NumberFormat(intlLocale(language), {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  });
  return formatter.format(amount);
}

/** Hiện dung lượng tệp theo đơn vị phù hợp, ví dụ `4,2 MB` — dùng cho tệp đính kèm, tài liệu tri thức. */
export function formatBytes(bytes: number, language: Language): string {
  let value = bytes;
  let unitIndex = 0;
  while (value >= BYTES_PER_UNIT && unitIndex < SIZE_UNITS.length - 1) {
    value /= BYTES_PER_UNIT;
    unitIndex += 1;
  }
  // Byte và số từ 100 trở lên không cần chữ số thập phân
  const fractionDigits = unitIndex === 0 || value >= 100 ? 0 : 1;
  const formatted = new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: fractionDigits }).format(value);
  return `${formatted} ${SIZE_UNITS[unitIndex]}`;
}
