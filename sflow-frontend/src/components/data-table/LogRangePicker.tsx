/**
 * Bộ chọn khoảng ngày của các màn nhật ký: mặc định 7 ngày gần nhất, tối đa 12 tháng — bằng thời hạn giữ nhật ký,
 * không chọn ngày tương lai. Ngày đi qua địa chỉ trang dạng `yyyy-MM-dd`.
 */
import { DatePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';

import { API_DATE_FORMAT, recentDaysRange, formatDate } from '@/utils/format/dateTime';

/** Khoảng mặc định khi mở màn nhật ký: 7 ngày gần nhất, tính cả hôm nay. */
const DEFAULT_RANGE_DAYS = 7;
/** Khoảng tra cứu tối đa, tính bằng tháng — bằng thời hạn giữ nhật ký. */
const MAX_RANGE_MONTHS = 12;
const API_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Khoảng ngày `yyyy-MM-dd` mặc định của màn nhật ký — gọi một lần khi mở màn để khoảng không trượt theo giờ. */
export function defaultLogRange(today = new Date()): { from: string; to: string } {
  return recentDaysRange(DEFAULT_RANGE_DAYS, today);
}

/** `true` khi chuỗi có dạng ngày `yyyy-MM-dd`. */
export function isApiDate(value: string): boolean {
  return API_DATE.test(value);
}

/** Chữ hiện của khoảng ngày trên chip lọc: ngày đúng dạng hiện `dd/MM/yyyy`, giá trị gõ sai trên địa chỉ hiện nguyên văn. */
export function displayLogRange(from: string, to: string): { from: string; to: string } {
  return { from: isApiDate(from) ? formatDate(from) : from, to: isApiDate(to) ? formatDate(to) : to };
}

/** `true` khi khoảng ngày đúng dạng, ngày đầu không sau ngày cuối, và dài tối đa 12 tháng. */
export function isValidLogRange(from: string, to: string): boolean {
  if (!isApiDate(from) || !isApiDate(to) || from > to) {
    return false;
  }
  const latestAllowedEnd = dayjs(from).add(MAX_RANGE_MONTHS, 'month');
  return !dayjs(to).isAfter(latestAllowedEnd);
}

/** Không cho chọn ngày tương lai, và không cho kéo khoảng dài quá 12 tháng tính từ ngày đã chọn trước. */
function isDateDisabled(current: Dayjs, info: { from?: Dayjs }): boolean {
  if (current.isAfter(dayjs(), 'day')) {
    return true;
  }
  if (!info.from) {
    return false;
  }
  return Math.abs(current.diff(info.from, 'month', true)) > MAX_RANGE_MONTHS;
}

/** Props của `LogRangePicker`. */
interface LogRangePickerProps {
  /** Ngày đầu `yyyy-MM-dd`. */
  from: string;
  /** Ngày cuối `yyyy-MM-dd`. */
  to: string;
  /** Chọn xong cả hai đầu khoảng. */
  onChange: (from: string, to: string) => void;
  /** `id` của nhãn hiển thị bên trên ô — cho trình đọc màn hình. */
  ariaLabelledBy: string;
}

/** Ô chọn khoảng ngày của bảng nhật ký. */
export function LogRangePicker({ from, to, onChange, ariaLabelledBy }: LogRangePickerProps) {
  const value: [Dayjs, Dayjs] | null = isApiDate(from) && isApiDate(to) ? [dayjs(from), dayjs(to)] : null;
  return (
    <DatePicker.RangePicker
      aria-labelledby={ariaLabelledBy}
      format="DD/MM/YYYY"
      allowClear={false}
      value={value}
      disabledDate={isDateDisabled}
      onChange={(next) => {
        const [start, end] = next ?? [];
        if (start && end) {
          onChange(start.format(API_DATE_FORMAT), end.format(API_DATE_FORMAT));
        }
      }}
    />
  );
}
