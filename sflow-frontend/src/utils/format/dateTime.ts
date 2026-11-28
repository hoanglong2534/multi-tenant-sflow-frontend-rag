/**
 * Định dạng ngày giờ dùng chung. Máy chủ trả thời điểm dạng ISO 8601 theo UTC; giao diện luôn hiện giờ Việt Nam
 * với dạng cố định `dd/MM/yyyy HH:mm[:ss]` ở cả hai ngôn ngữ, để cột bảng không đổi bề rộng khi đổi ngôn ngữ.
 */
import dayjs from 'dayjs';

import type { Language } from '@/types/enums';

import { DISPLAY_TIME_ZONE, intlLocale } from './locale';

const MINUTE_MS = 60_000;
/** Một ngày tính bằng mili giây. */
export const DAY_MS = 86_400_000;
/** Dạng ngày `yyyy-MM-dd` mà máy chủ nhận và trả — chuỗi định dạng của dayjs. */
export const API_DATE_FORMAT = 'YYYY-MM-DD';
/** Từ mốc này trở đi không hiện "x ngày trước" nữa mà hiện ngày giờ cụ thể. */
const RELATIVE_LIMIT_DAYS = 7;
/** Chữ hiện thay cho ngày giờ khi máy chủ không trả hoặc trả giá trị không đọc được. */
export const MISSING_DATE_TEXT = '—';

/** Có phải một thời điểm đọc được không — máy chủ trả thiếu hoặc sai dạng thì các hàm định dạng hiện "—" thay vì báo lỗi. */
function isReadableDate(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(new Date(value).getTime());
}

/** Tách một thời điểm thành ngày, tháng, năm, giờ, phút, giây theo giờ Việt Nam. */
function toVietnamParts(iso: string, withTime: boolean, withSeconds: boolean): Record<string, string> {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: DISPLAY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  };
  if (withTime) {
    options.hour = '2-digit';
    options.minute = '2-digit';
    options.hourCycle = 'h23';
  }
  if (withTime && withSeconds) {
    options.second = '2-digit';
  }
  // Dùng en-GB chỉ để lấy từng phần số; thứ tự ghép do hàm gọi quyết định
  const parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(new Date(iso));
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

/**
 * Hiện một thời điểm thành `14/10/2026 09:15` theo giờ Việt Nam.
 * @param options.seconds hiện thêm giây — các trang nhật ký cần hiển thị tới giây.
 */
export function formatDateTime(iso: string | null | undefined, options: { seconds?: boolean } = {}): string {
  if (!isReadableDate(iso)) return MISSING_DATE_TEXT;
  const withSeconds = options.seconds ?? false;
  const p = toVietnamParts(iso, true, withSeconds);
  const time = withSeconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
  return `${p.day}/${p.month}/${p.year} ${time}`;
}

/** Hiện một ngày thành `14/10/2026`. Nhận cả chuỗi `yyyy-MM-dd` lẫn thời điểm ISO đầy đủ; thiếu hoặc sai dạng thì "—". */
export function formatDate(value: string | null | undefined): string {
  if (!isReadableDate(value)) return MISSING_DATE_TEXT;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
  const p = toVietnamParts(value, false, false);
  return `${p.day}/${p.month}/${p.year}`;
}

/** Hiện một tháng `yyyy-MM` thành `09/2026`. */
export function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-');
  return `${monthNumber}/${year}`;
}

/**
 * Hiện thời điểm dạng tương đối khi còn dưới 7 ngày ("5 phút trước", "hôm qua"); cũ hơn thì hiện ngày giờ cụ thể.
 * @param now mốc "bây giờ" tính bằng mili giây — truyền vào khi cần kết quả cố định để kiểm thử.
 */
export function formatRelativeTime(iso: string | null | undefined, language: Language, now = Date.now()): string {
  if (!isReadableDate(iso)) return MISSING_DATE_TEXT;
  const diffMs = new Date(iso).getTime() - now;
  const isTooOld = -diffMs >= RELATIVE_LIMIT_DAYS * DAY_MS;
  // Thời điểm ở tương lai quá một phút (đồng hồ máy lệch) cũng hiện ngày giờ cụ thể cho khỏi khó hiểu
  const isInFuture = diffMs > MINUTE_MS;
  if (isTooOld || isInFuture) {
    return formatDateTime(iso);
  }

  const relative = new Intl.RelativeTimeFormat(intlLocale(language), { numeric: 'auto' });
  const minutes = Math.round(diffMs / MINUTE_MS);
  if (Math.abs(minutes) < 1) {
    return relative.format(0, 'second');
  }
  if (Math.abs(minutes) < 60) {
    return relative.format(minutes, 'minute');
  }
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) {
    return relative.format(hours, 'hour');
  }
  return relative.format(Math.round(hours / 24), 'day');
}

/** Đổi một thời điểm thành chuỗi `yyyy-MM-dd` theo giờ Việt Nam — dạng ngày mà máy chủ nhận. */
export function toApiDate(date: Date): string {
  const p = toVietnamParts(date.toISOString(), false, false);
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * Số ngày từ hôm nay (giờ Việt Nam) tới một ngày `yyyy-MM-dd`; âm = đã qua. Dùng cho "còn N ngày" và "Quá hạn N ngày"
 * ở các màn doanh nghiệp, hợp đồng, hoá đơn.
 */
export function daysUntil(date: string, now = new Date()): number {
  const today = Date.parse(`${toApiDate(now)}T00:00:00Z`);
  return Math.round((Date.parse(`${date}T00:00:00Z`) - today) / DAY_MS);
}

/** Khoảng `N` ngày gần nhất tính cả hôm nay, dạng `yyyy-MM-dd` — gọi một lần khi mở trang để khoảng không trượt theo giờ. */
export function recentDaysRange(days: number, today = new Date()): { from: string; to: string } {
  const firstDay = new Date(today.getTime() - (days - 1) * DAY_MS);
  return { from: toApiDate(firstDay), to: toApiDate(today) };
}

/** Tháng hiện tại theo giờ máy người dùng, dạng `yyyy-MM`. */
export function currentMonth(): string {
  return dayjs().format('YYYY-MM');
}
