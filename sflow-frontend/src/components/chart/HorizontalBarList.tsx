/**
 * Biểu đồ thanh ngang dựng bằng HTML (không dùng thư viện biểu đồ): mỗi dòng một tên, một thanh dài theo giá trị và con số.
 * Dòng bấm được là nút thật — dùng được bằng bàn phím, đọc được bằng trình đọc màn hình. Quá 10 dòng thì gom phần còn lại
 * thành "Khác" (không bấm được). Dùng ở báo cáo đơn (theo đơn vị, theo lĩnh vực) và báo cáo thời gian xử lý (phân bố).
 */
import { Flex, theme, Typography } from 'antd';

import { CHART_SERIES_COLORS } from './chartPalette';

/** Một dòng của biểu đồ. */
export interface BarListItem {
  /** Khoá dòng, báo về khi bấm. */
  key: string;
  /** Tên dòng. */
  label: string;
  /** Giá trị (không âm). */
  value: number;
}

/** Props của `HorizontalBarList`. */
interface HorizontalBarListProps {
  /** Các dòng theo thứ tự hiện (trang tự sắp). */
  items: BarListItem[];
  /** Định dạng con số cuối dòng. */
  formatValue: (value: number) => string;
  /** Bấm một dòng; bỏ trống thì các dòng chỉ để xem. */
  onSelect?: (key: string) => void;
  /** Tên dòng gom "Khác" theo ngôn ngữ giao diện; bỏ trống thì không gom. */
  otherLabel?: string;
  /** Số dòng tối đa trước khi gom "Khác". */
  maxItems?: number;
  /** Nhãn của cả biểu đồ cho trình đọc màn hình. */
  ariaLabel: string;
  /** Khoá kiểm thử. */
  testId?: string;
}

const DEFAULT_MAX_ITEMS = 10;
const LABEL_WIDTH = 168;
const VALUE_WIDTH = 56;
const BAR_HEIGHT = 12;
/** Thanh nhỏ nhất khi giá trị lớn hơn 0, phần trăm bề rộng — để giá trị rất nhỏ vẫn thấy được. */
const MIN_VISIBLE_PERCENT = 1;
const OTHER_KEY = '__other';

/** Giữ `maxItems - 1` dòng đầu, gom phần còn lại thành một dòng "Khác". */
function foldItems(items: BarListItem[], maxItems: number, otherLabel: string | undefined): BarListItem[] {
  if (!otherLabel || items.length <= maxItems) return items;
  const kept = items.slice(0, maxItems - 1);
  const otherValue = items.slice(maxItems - 1).reduce((sum, item) => sum + item.value, 0);
  return [...kept, { key: OTHER_KEY, label: otherLabel, value: otherValue }];
}

/** Biểu đồ thanh ngang dạng danh sách. */
export function HorizontalBarList({ items, formatValue, onSelect, otherLabel, maxItems = DEFAULT_MAX_ITEMS, ariaLabel, testId }: HorizontalBarListProps) {
  const { token } = theme.useToken();
  const shown = foldItems(items, maxItems, otherLabel);
  const maxValue = Math.max(0, ...shown.map((item) => item.value));

  return (
    <Flex vertical gap={token.marginXXS} role="list" aria-label={ariaLabel} data-testid={testId}>
      {shown.map((item) => {
        const percent = maxValue === 0 ? 0 : Math.max(item.value > 0 ? MIN_VISIBLE_PERCENT : 0, (item.value / maxValue) * 100);
        const row = (
          <Flex align="center" gap={token.marginSM} style={{ width: '100%' }}>
            <Typography.Text ellipsis={{ tooltip: item.label }} style={{ width: LABEL_WIDTH, flex: 'none', textAlign: 'left' }}>
              {item.label}
            </Typography.Text>
            <div style={{ flex: 1, height: BAR_HEIGHT, background: token.colorFillQuaternary, borderRadius: 2 }}>
              <div style={{ width: `${percent}%`, height: '100%', background: CHART_SERIES_COLORS[0], borderRadius: '0 4px 4px 0' }} />
            </div>
            <Typography.Text strong style={{ width: VALUE_WIDTH, flex: 'none', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {formatValue(item.value)}
            </Typography.Text>
          </Flex>
        );
        const isClickable = Boolean(onSelect) && item.key !== OTHER_KEY;
        return (
          <div role="listitem" key={item.key} data-testid="bar-row">
            {isClickable ? (
              <button
                type="button"
                aria-label={`${item.label}: ${formatValue(item.value)}`}
                onClick={() => onSelect?.(item.key)}
                style={{ width: '100%', padding: `${token.paddingXXS}px ${token.paddingXS}px`, border: 'none', borderRadius: token.borderRadiusSM, background: 'transparent', cursor: 'pointer', font: 'inherit' }}
              >
                {row}
              </button>
            ) : (
              <div style={{ padding: `${token.paddingXXS}px ${token.paddingXS}px` }}>{row}</div>
            )}
          </div>
        );
      })}
    </Flex>
  );
}
