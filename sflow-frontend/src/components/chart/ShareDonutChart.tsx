/**
 * Biểu đồ tròn rỗng tâm (bọc thư viện Recharts) kèm bảng số bên cạnh: mỗi phần một dòng — ô màu, tên, giá trị, phần trăm.
 * Quá bốn phần thì gom phần nhỏ nhất vào "Khác". Bảng số là cách đọc chính cho người không phân biệt được màu; hình chỉ
 * minh hoạ tỷ lệ.
 */
import { Flex, theme, Typography } from 'antd';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

import { CHART_MAX_SERIES, CHART_OTHER_COLOR, seriesColor } from './chartPalette';

/** Một phần của biểu đồ. */
interface ShareSlice {
  /** Khoá phần. */
  key: string;
  /** Tên phần. */
  label: string;
  /** Giá trị (không âm). */
  value: number;
}

/** Props của `ShareDonutChart`. */
interface ShareDonutChartProps {
  /** Các phần, lớn nhất trước. */
  slices: ShareSlice[];
  /** Tên phần gom "Khác" theo ngôn ngữ giao diện. */
  otherLabel: string;
  /** Câu tóm tắt cho trình đọc màn hình. */
  summary: string;
  /** Định dạng giá trị trong bảng số và chú giải. */
  formatValue: (value: number) => string;
  /** Khoá kiểm thử của bảng số. */
  testId?: string;
}

const CHART_SIZE = 180;
const INNER_RADIUS = 52;
const OUTER_RADIUS = 84;
/** Viền giữa hai phần liền nhau, điểm ảnh — tách màu cho dễ nhìn. */
const SLICE_GAP = 2;
const SWATCH_SIZE = 10;

/** Giữ bốn phần lớn nhất, gom phần còn lại thành "Khác". */
function foldSlices(slices: ShareSlice[], otherLabel: string): ShareSlice[] {
  // Máy chủ không bảo đảm thứ tự — sắp lớn trước rồi mới gom, không thì phần 0 được giữ còn phần lớn rơi vào "Khác"
  const sorted = [...slices].sort((a, b) => b.value - a.value);
  if (sorted.length <= CHART_MAX_SERIES) return sorted;
  const kept = sorted.slice(0, CHART_MAX_SERIES - 1);
  const otherValue = sorted.slice(CHART_MAX_SERIES - 1).reduce((sum, slice) => sum + slice.value, 0);
  // Phần bị gom toàn số 0 (gói chưa ai dùng) thì không cần dòng "Khác 0 · 0%"
  if (otherValue === 0) return kept;
  return [...kept, { key: '__other', label: otherLabel, value: otherValue }];
}

/**
 * Đổi các giá trị thành phần trăm nguyên cộng lại đúng 100 (làm tròn theo phần dư lớn nhất): làm tròn từng phần riêng lẻ
 * có thể ra 101% hoặc 99%.
 * @returns phần trăm của từng giá trị, cùng thứ tự; tổng bằng 0 thì toàn 0.
 */
function toWholePercents(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total === 0) return values.map(() => 0);
  const exact = values.map((value) => (value / total) * 100);
  const result = exact.map(Math.floor);
  const missing = 100 - result.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact.map((value, index) => ({ index, remainder: value - Math.floor(value) })).sort((a, b) => b.remainder - a.remainder);
  byRemainder.slice(0, missing).forEach(({ index }) => {
    result[index] += 1;
  });
  return result;
}

/** Biểu đồ tròn kèm bảng số. */
export function ShareDonutChart({ slices, otherLabel, summary, formatValue, testId }: ShareDonutChartProps) {
  const { token } = theme.useToken();
  const shown = foldSlices(slices, otherLabel);
  const percents = toWholePercents(shown.map((slice) => slice.value));
  const colorOf = (slice: ShareSlice, index: number) => (slice.key === '__other' ? CHART_OTHER_COLOR : seriesColor(index));

  return (
    <Flex gap={token.marginLG} align="center" wrap>
      <div role="img" aria-label={summary} style={{ width: CHART_SIZE, height: CHART_SIZE, flex: 'none' }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={shown} dataKey="value" nameKey="label" innerRadius={INNER_RADIUS} outerRadius={OUTER_RADIUS} stroke={token.colorBgContainer} strokeWidth={SLICE_GAP} isAnimationActive={false}>
              {shown.map((slice, index) => (
                <Cell key={slice.key} fill={colorOf(slice, index)} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [formatValue(Number(value)), name]}
              contentStyle={{ borderRadius: token.borderRadius, fontSize: token.fontSize }}
              itemStyle={{ color: token.colorText }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <table data-testid={testId} style={{ borderCollapse: 'collapse', flex: 1, minWidth: 200 }}>
        <tbody>
          {shown.map((slice, index) => {
            const percent = percents[index];
            return (
              <tr key={slice.key}>
                <td style={{ padding: `${token.paddingXXS}px ${token.paddingXS}px ${token.paddingXXS}px 0`, width: SWATCH_SIZE }}>
                  <span aria-hidden style={{ display: 'inline-block', width: SWATCH_SIZE, height: SWATCH_SIZE, borderRadius: 2, background: colorOf(slice, index) }} />
                </td>
                <td style={{ padding: `${token.paddingXXS}px 0` }}>
                  <Typography.Text>{slice.label}</Typography.Text>
                </td>
                <td style={{ padding: `${token.paddingXXS}px ${token.paddingXS}px`, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                  <Typography.Text strong>{formatValue(slice.value)}</Typography.Text>
                </td>
                <td style={{ padding: `${token.paddingXXS}px 0`, textAlign: 'right', fontVariantNumeric: 'tabular-nums', width: 48 }}>
                  <Typography.Text type="secondary">{percent}%</Typography.Text>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Flex>
  );
}
