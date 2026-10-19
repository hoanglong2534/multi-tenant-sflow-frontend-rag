/**
 * Định dạng riêng của trang báo cáo: thời lượng tính bằng giờ thành chữ "2 ngày 4 giờ", phần trăm một chữ số thập phân,
 * tiền rút gọn trên trục biểu đồ ("45 tr"), nhãn tháng ngắn dưới cột.
 */
import type { TFunction } from 'i18next';

import type { Language } from '@/types/enums';
import { formatNumber } from '@/utils/format/number';

const HOURS_PER_DAY = 24;
const HOUR_MS = 3_600_000;
const MINUTES_PER_HOUR = 60;
const MILLION = 1_000_000;
const THOUSAND = 1_000;

/**
 * Thời lượng thành chữ: từ một ngày trở lên "N ngày M giờ", dưới một ngày "N giờ M phút", dưới một giờ "M phút".
 * @param hours số giờ; `null` → "—".
 */
export function formatDuration(hours: number | null, t: TFunction): string {
  if (hours === null) return '—';
  const totalMinutes = Math.round(hours * MINUTES_PER_HOUR);
  const days = Math.floor(totalMinutes / (HOURS_PER_DAY * MINUTES_PER_HOUR));
  const restHours = Math.floor((totalMinutes % (HOURS_PER_DAY * MINUTES_PER_HOUR)) / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  if (days > 0) return t('h_report:duration.daysHours', { days, hours: restHours });
  if (restHours > 0) return t('h_report:duration.hoursMinutes', { hours: restHours, minutes });
  return t('h_report:duration.minutes', { minutes });
}

/**
 * Đã quá hạn bao lâu: từ một ngày trở lên "quá N ngày", dưới một ngày "quá N giờ" (ít nhất 1 giờ).
 * @param dueIso hạn đã qua, chuỗi ISO 8601.
 */
export function formatOverdue(dueIso: string, t: TFunction, now = Date.now()): string {
  const hours = Math.max(1, Math.floor((now - Date.parse(dueIso)) / HOUR_MS));
  if (hours >= HOURS_PER_DAY) return t('h_report:tenant.overdueDays', { count: Math.floor(hours / HOURS_PER_DAY) });
  return t('h_report:tenant.overdueHours', { count: hours });
}

/** Phần trăm một chữ số thập phân kèm dấu %, ví dụ `4,1%`; `null` → "—". */
export function formatPercent(value: number | null, language: Language): string {
  return value === null ? '—' : `${formatNumber(value, language, 1)}%`;
}

/** Tiền rút gọn cho trục biểu đồ: `45 tr`, `850 N`, `0`. */
export function formatCompactVnd(amount: number, language: Language, t: TFunction): string {
  if (amount >= MILLION) return t('h_report:money.million', { n: formatNumber(amount / MILLION, language, 1) });
  if (amount >= THOUSAND) return t('h_report:money.thousand', { n: formatNumber(amount / THOUSAND, language) });
  return formatNumber(amount, language);
}

/** Nhãn tháng ngắn dưới cột, `2026-09` → `09/26`. */
export function shortMonth(month: string): string {
  const [year = '', monthNumber = ''] = month.split('-');
  return `${monthNumber}/${year.slice(2)}`;
}
