/**
 * Tính chữ hiện về thời gian của đơn: hạn còn lại hoặc đã quá ("Quá hạn 2 ngày", "Còn 5 giờ"), thời gian giữ một bước
 * ("3 giờ 20 phút"), tổng thời gian xử lý. Chỉ tính toán, không gọi API — trang danh sách và chi tiết đơn dùng chung.
 */
import type { StatusTone } from '@/components/status/StatusTag';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Một câu về hạn kèm sắc thái màu. */
export interface DeadlineText {
  /** Khoá câu trong tệp ngôn ngữ của đơn từ. */
  key: 'deadline.overdueDays' | 'deadline.overdueHours' | 'deadline.leftDays' | 'deadline.leftHours';
  /** Số ngày hoặc số giờ. */
  n: number;
  /** Màu: quá hạn đỏ, sắp hạn vàng, còn thoải mái trung tính. */
  tone: StatusTone;
}

/**
 * Câu về hạn của một mốc so với lúc `now`: quá hạn tính theo ngày (dưới một ngày thì theo giờ); còn hạn dưới hai ngày tính
 * theo giờ, còn lại theo ngày.
 * @param isNear `true` khi máy chủ báo đơn còn dưới một phần tư thời hạn — tô vàng.
 */
export function deadlineText(dueDate: string, now: number, isNear: boolean): DeadlineText {
  const diff = Date.parse(dueDate) - now;
  if (diff < 0) {
    const overdueMs = -diff;
    if (overdueMs < DAY_MS) return { key: 'deadline.overdueHours', n: Math.max(1, Math.floor(overdueMs / HOUR_MS)), tone: 'error' };
    return { key: 'deadline.overdueDays', n: Math.floor(overdueMs / DAY_MS), tone: 'error' };
  }
  const tone: StatusTone = isNear ? 'warning' : 'neutral';
  if (diff < 2 * DAY_MS) return { key: 'deadline.leftHours', n: Math.max(1, Math.floor(diff / HOUR_MS)), tone };
  return { key: 'deadline.leftDays', n: Math.floor(diff / DAY_MS), tone };
}

/** Một khoảng thời gian tách thành phần để dựng câu. */
export interface DurationParts {
  /** Khoá câu trong tệp ngôn ngữ của đơn từ. */
  key: 'duration.daysHours' | 'duration.hoursMinutes' | 'duration.minutes';
  /** Số ngày (chỉ dùng với khoá ngày giờ). */
  d: number;
  /** Số giờ. */
  h: number;
  /** Số phút. */
  m: number;
}

/** Tách khoảng thời gian giữa hai mốc ISO thành ngày giờ hoặc giờ phút; `end` bỏ trống = tới `now`. */
export function durationBetween(start: string, end: string | null, now: number): DurationParts {
  const endMs = end ? Date.parse(end) : now;
  const total = Math.max(0, endMs - Date.parse(start));
  const days = Math.floor(total / DAY_MS);
  const hours = Math.floor((total % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((total % HOUR_MS) / MINUTE_MS);
  if (days > 0) return { key: 'duration.daysHours', d: days, h: hours, m: minutes };
  if (hours > 0) return { key: 'duration.hoursMinutes', d: 0, h: hours, m: minutes };
  return { key: 'duration.minutes', d: 0, h: 0, m: minutes };
}
