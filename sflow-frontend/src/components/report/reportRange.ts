/**
 * Khoảng thời gian của các trang báo cáo: khoảng mặc định, bốn nút nhanh (tháng này · quý này · năm nay · 12 tháng gần nhất)
 * và cách kiểm khoảng hợp lệ. Khoảng ngày dạng `yyyy-MM-dd`, khoảng tháng dạng `yyyy-MM`, cả hai đi qua địa chỉ trang.
 */
import dayjs, { type Dayjs } from 'dayjs';

import { API_DATE_FORMAT } from '@/utils/format/dateTime';

/** Báo cáo chọn theo ngày hay theo tháng. */
export type RangeUnit = 'day' | 'month';

/** Một khoảng thời gian. */
export interface ReportRange {
  /** Đầu khoảng — `yyyy-MM-dd` hoặc `yyyy-MM` theo đơn vị. */
  from: string;
  /** Cuối khoảng, cùng dạng với `from`. */
  to: string;
}

/** Bốn nút nhanh. */
export const QUICK_RANGES = ['thisMonth', 'thisQuarter', 'thisYear', 'last12Months'] as const;
/** Một nút nhanh. */
export type QuickRange = (typeof QUICK_RANGES)[number];

const MONTHS_IN_QUARTER = 3;
const MONTHS_IN_YEAR = 12;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const FORMAT: Record<RangeUnit, string> = { day: API_DATE_FORMAT, month: 'YYYY-MM' };

/** Đầu và cuối (hai mốc dayjs) của một nút nhanh tính tới hôm nay. */
function quickBounds(quick: QuickRange, today: Dayjs): [Dayjs, Dayjs] {
  switch (quick) {
    case 'thisMonth':
      return [today.startOf('month'), today];
    case 'thisQuarter': {
      const quarterStartMonth = Math.floor(today.month() / MONTHS_IN_QUARTER) * MONTHS_IN_QUARTER;
      return [today.month(quarterStartMonth).startOf('month'), today];
    }
    case 'thisYear':
      return [today.startOf('year'), today];
    case 'last12Months':
      return [today.subtract(MONTHS_IN_YEAR - 1, 'month').startOf('month'), today];
  }
}

/** Khoảng của một nút nhanh theo đơn vị. "12 tháng gần nhất" theo ngày tính từ đầu tháng cách đây 11 tháng tới hôm nay. */
export function quickRange(quick: QuickRange, unit: RangeUnit, today = dayjs()): ReportRange {
  const [start, end] = quickBounds(quick, today);
  return { from: start.format(FORMAT[unit]), to: end.format(FORMAT[unit]) };
}

/**
 * Nút nhanh đang khớp đúng khoảng đã chọn; `null` khi khoảng tự chọn. Vài nút có lúc cho cùng một khoảng (tháng 12: "Năm nay"
 * và "12 tháng"; tháng 1: ba nút đầu) — khi đó lấy `preferred` nếu nút đó cũng khớp, để nút sáng đúng là nút người dùng vừa bấm.
 */
export function matchingQuickRange(range: ReportRange, unit: RangeUnit, preferred: QuickRange | null = null): QuickRange | null {
  const matches = QUICK_RANGES.filter((quick) => {
    const candidate = quickRange(quick, unit);
    return candidate.from === range.from && candidate.to === range.to;
  });
  if (preferred !== null && matches.includes(preferred)) return preferred;
  return matches[0] ?? null;
}

/**
 * `true` khi khoảng đúng dạng, đầu không sau cuối và dài tối đa `maxMonths` tháng (theo ngày: tính cả ngày đầu và cuối).
 */
export function isValidReportRange(range: ReportRange, unit: RangeUnit, maxMonths: number): boolean {
  const pattern = unit === 'day' ? DAY_PATTERN : MONTH_PATTERN;
  if (!pattern.test(range.from) || !pattern.test(range.to) || range.from > range.to) return false;
  if (unit === 'month') {
    return dayjs(`${range.to}-01`).diff(dayjs(`${range.from}-01`), 'month') + 1 <= maxMonths;
  }
  const latestAllowedEnd = dayjs(range.from).add(maxMonths, 'month').subtract(1, 'day');
  return !dayjs(range.to).isAfter(latestAllowedEnd);
}

/** Khoảng rộng nhất cho phép tính tới hôm nay — đích của nút "Mở rộng khoảng" khi khoảng đang chọn không có số liệu. */
export function widestRange(unit: RangeUnit, maxMonths: number, today = dayjs()): ReportRange {
  const start = today.subtract(maxMonths - 1, 'month').startOf('month');
  return { from: start.format(FORMAT[unit]), to: today.format(FORMAT[unit]) };
}
