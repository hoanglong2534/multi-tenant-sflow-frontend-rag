/**
 * Hàm dùng chung của các mock báo cáo (nền tảng và doanh nghiệp): kiểm khoảng ngày / khoảng tháng, liệt kê các tháng của một
 * khoảng, tính phần trăm, dựng tệp CSV nhiều khối (máy chủ thật trả xlsx nhiều trang tính — mỗi khối CSV ứng với một trang).
 */
import type { DownloadedFile } from '@/lib/api/download';
import type { EndpointCode } from '@/lib/api/envelope';

import { toCsvFile } from './csv';
import { fail, vietnamDateOf } from './mockServer';

const DAY_MS = 86_400_000;
const MONTHS_PER_YEAR = 12;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

/** Ngày `yyyy-MM-dd` (giờ Việt Nam) của một mốc ISO; `null` khi chưa có mốc. */
export function dayOfIso(iso: string | null): string | null {
  return iso ? vietnamDateOf(Date.parse(iso)) : null;
}

/** Tháng `yyyy-MM` (giờ Việt Nam) của một mốc ISO. */
export function monthOfIso(iso: string): string {
  return vietnamDateOf(Date.parse(iso)).slice(0, 7);
}

/** Cộng `days` ngày vào ngày `yyyy-MM-dd`. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Số ngày từ `from` tới `to` (`yyyy-MM-dd`), âm khi `to` trước `from`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** Số thứ tự tháng tính từ năm 0 — để so và đếm khoảng cách giữa hai tháng. */
function monthIndex(month: string): number {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number);
  return year * MONTHS_PER_YEAR + (monthNumber - 1);
}

/** Tháng `yyyy-MM` ứng với số thứ tự tháng. */
function monthFromIndex(index: number): string {
  const year = Math.floor(index / MONTHS_PER_YEAR);
  const monthNumber = (index % MONTHS_PER_YEAR) + 1;
  return `${year}-${String(monthNumber).padStart(2, '0')}`;
}

/** Mọi tháng `yyyy-MM` từ `fromMonth` tới `toMonth`, tính cả hai đầu. */
export function monthsBetween(fromMonth: string, toMonth: string): string[] {
  const months: string[] = [];
  for (let index = monthIndex(fromMonth); index <= monthIndex(toMonth); index += 1) {
    months.push(monthFromIndex(index));
  }
  return months;
}

/** Ngày cuối của tháng `yyyy-MM`. */
export function lastDayOfMonth(month: string): string {
  const nextMonthFirstDay = `${monthFromIndex(monthIndex(month) + 1)}-01`;
  return addDays(nextMonthFirstDay, -1);
}

/** Báo lỗi khoảng sai dưới ô chọn khoảng (400, ô `to`). */
function failRange(endpoint: EndpointCode): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'to', message: '' }] });
}

/**
 * Kiểm khoảng ngày của báo cáo: đúng dạng, ngày đầu không sau ngày cuối, dài tối đa `maxMonths` tháng. Sai → 400.
 */
export function requireDayRange(endpoint: EndpointCode, from: string, to: string, maxMonths: number): void {
  if (!DAY_PATTERN.test(from) || !DAY_PATTERN.test(to) || from > to) failRange(endpoint);
  const monthSpan = monthIndex(to.slice(0, 7)) - monthIndex(from.slice(0, 7));
  const isTooLong = monthSpan > maxMonths || (monthSpan === maxMonths && to.slice(8) >= from.slice(8));
  if (isTooLong) failRange(endpoint);
}

/** Kiểm khoảng tháng: đúng dạng `yyyy-MM`, tháng đầu không sau tháng cuối, tối đa `maxMonths` tháng. Sai → 400. */
export function requireMonthRange(endpoint: EndpointCode, from: string, to: string, maxMonths: number): void {
  if (!MONTH_PATTERN.test(from) || !MONTH_PATTERN.test(to) || from > to) failRange(endpoint);
  if (monthIndex(to) - monthIndex(from) + 1 > maxMonths) failRange(endpoint);
}

/** `true` khi ngày nằm trong khoảng (tính cả hai đầu); ngày `null` thì không. */
export function isDayInRange(day: string | null, from: string, to: string): boolean {
  return day !== null && day >= from && day <= to;
}

/** Phần trăm `part / whole` làm tròn một chữ số thập phân; mẫu số 0 → `null`. */
export function percentOf(part: number, whole: number): number | null {
  if (whole === 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/** Một khối của tệp CSV nhiều khối — ứng với một trang tính của tệp xlsx thật. */
export interface CsvSection {
  /** Tên khối, in thành một dòng riêng ở đầu khối. */
  title: string;
  /** Dòng tiêu đề cột. */
  header: string[];
  /** Các dòng dữ liệu. */
  rows: (string | number | null)[][];
}

/** Ghép nhiều khối thành một tệp CSV: mỗi khối mở đầu bằng dòng tên khối, các khối cách nhau một dòng trống. */
export function toSectionedCsvFile(sections: CsvSection[], filename: string): DownloadedFile {
  const lines: (string | number | null)[][] = [];
  sections.forEach((section, index) => {
    if (index > 0) lines.push([]);
    lines.push([`[${section.title}]`], section.header, ...section.rows);
  });
  const [first = [], ...rest] = lines;
  return toCsvFile(first.map((cell) => String(cell ?? '')), rest, filename);
}
