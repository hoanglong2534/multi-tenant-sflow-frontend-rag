/**
 * Ô chọn khoảng thời gian của các trang báo cáo: ô chọn khoảng ngày hoặc khoảng tháng, bốn nút nhanh bên cạnh, câu lỗi
 * ngay dưới ô khi khoảng sai (đầu sau cuối hoặc dài quá mức cho phép). Khoảng sai thì trang không gọi máy chủ.
 */
import { DatePicker, Flex, Radio, theme, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { API_DATE_FORMAT } from '@/utils/format/dateTime';

import { isValidReportRange, matchingQuickRange, QUICK_RANGES, quickRange, type QuickRange, type RangeUnit, type ReportRange } from './reportRange';

/** Props của `ReportRangePicker`. */
interface ReportRangePickerProps {
  /** Khoảng đang chọn. */
  value: ReportRange;
  /** Chọn khoảng mới. */
  onChange: (range: ReportRange) => void;
  /** Chọn theo ngày hay theo tháng. */
  unit: RangeUnit;
  /** Khoảng dài nhất cho phép, tháng. */
  maxMonths: number;
  /** Nhãn của ô cho trình đọc màn hình. */
  ariaLabel: string;
}

const FORMAT: Record<RangeUnit, { api: string; display: string }> = {
  day: { api: API_DATE_FORMAT, display: 'DD/MM/YYYY' },
  month: { api: 'YYYY-MM', display: 'MM/YYYY' },
};

/** Không cho chọn ngày (tháng) sau hôm nay. */
function isFuture(current: Dayjs, unit: RangeUnit): boolean {
  return current.isAfter(dayjs(), unit);
}

/** Ô chọn khoảng thời gian kèm nút nhanh và câu lỗi. */
export function ReportRangePicker({ value, onChange, unit, maxMonths, ariaLabel }: ReportRangePickerProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const format = FORMAT[unit];
  // dayjs đọc được cả `yyyy-MM-dd` lẫn `yyyy-MM` mà không cần khai định dạng
  const parsed: [Dayjs, Dayjs] = [dayjs(value.from), dayjs(value.to)];
  const pickerValue = parsed[0].isValid() && parsed[1].isValid() ? parsed : null;
  const isValid = isValidReportRange(value, unit, maxMonths);
  // Nút nhanh người dùng vừa bấm — nhớ lại vì nó có thể trùng khoảng với nút khác, mà nút sáng phải là nút vừa bấm
  const [pickedQuick, setPickedQuick] = useState<QuickRange | null>(null);
  const activeQuick = matchingQuickRange(value, unit, pickedQuick);

  return (
    <Flex vertical gap={token.marginXXS}>
      <Flex gap={token.marginSM} align="center" wrap>
        <DatePicker.RangePicker
          picker={unit === 'month' ? 'month' : 'date'}
          aria-label={ariaLabel}
          format={format.display}
          allowClear={false}
          value={pickerValue}
          status={isValid ? undefined : 'error'}
          disabledDate={(current) => isFuture(current, unit)}
          onChange={(next) => {
            const [start, end] = next ?? [];
            if (!start || !end) return;
            setPickedQuick(null);
            onChange({ from: start.format(format.api), to: end.format(format.api) });
          }}
          data-testid="report-range"
        />
        <Radio.Group
          optionType="button"
          size="middle"
          value={activeQuick}
          onChange={(event) => {
            const quick = event.target.value as QuickRange;
            setPickedQuick(quick);
            onChange(quickRange(quick, unit));
          }}
          options={QUICK_RANGES.map((quick) => ({ value: quick, label: t(`reportRange.${quick}`) }))}
        />
      </Flex>
      {isValid ? null : (
        <Typography.Text type="danger" role="alert" data-testid="report-range-error">
          {t('reportRange.invalid', { n: maxMonths })}
        </Typography.Text>
      )}
    </Flex>
  );
}
