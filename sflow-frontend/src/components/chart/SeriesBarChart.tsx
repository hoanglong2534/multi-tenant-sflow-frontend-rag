/**
 * Biểu đồ cột theo nhóm (bọc thư viện Recharts) — mỗi nhóm (thường là một tháng) một cụm cột, một hoặc nhiều chuỗi. Rê chuột
 * hiện số từng chuỗi; bấm một cụm cột thì báo nhóm đó cho trang (ví dụ lọc theo tháng). Hai chuỗi trở lên thì có chú giải.
 * Trình đọc màn hình nhận một câu tóm tắt thay cho hình — trang luôn kèm bảng số hoặc thẻ số bên cạnh.
 */
import { theme } from 'antd';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { seriesColor } from './chartPalette';

/** Một nhóm cột. */
export interface SeriesBarGroup {
  /** Khoá nhóm báo về khi bấm, ví dụ `2026-09`. */
  key: string;
  /** Nhãn dưới cụm cột, ví dụ `09/26`. */
  label: string;
  /** Chữ đầy đủ trong chú giải khi rê chuột, ví dụ `Tháng 09/2026`. */
  title: string;
  /** Giá trị của từng chuỗi, theo khoá chuỗi. */
  values: Record<string, number>;
}

/** Một chuỗi số. */
export interface SeriesDefinition {
  /** Khoá chuỗi, trùng khoá trong `values`. */
  key: string;
  /** Tên chuỗi trong chú giải. */
  label: string;
}

/** Props của `SeriesBarChart`. */
interface SeriesBarChartProps {
  /** Các nhóm theo thứ tự trên trục ngang. */
  groups: SeriesBarGroup[];
  /** Các chuỗi; chuỗi thứ n lấy màu thứ n của bảng màu biểu đồ. */
  series: SeriesDefinition[];
  /** Câu tóm tắt cho trình đọc màn hình. */
  summary: string;
  /** Định dạng số trên trục và trong chú giải khi rê chuột. */
  formatValue: (value: number) => string;
  /** Bấm một cụm cột; bỏ trống thì cột không bấm được. */
  onGroupClick?: (key: string) => void;
  /** Nhóm đang được chọn — các nhóm khác nhạt đi. */
  activeKey?: string | null;
  /** Chiều cao, điểm ảnh. */
  height?: number;
}

const DEFAULT_HEIGHT = 260;
/** Bề rộng trục số bên trái, điểm ảnh — đủ cho số tiền rút gọn như `45 tr`. */
const Y_AXIS_WIDTH = 64;
/** Độ mờ của cột không được chọn khi đang chọn một nhóm. */
const DIMMED_OPACITY = 0.35;
/** Bo góc đầu cột, điểm ảnh. */
const BAR_RADIUS = 4;

/** Biểu đồ cột theo nhóm, một hoặc nhiều chuỗi. */
export function SeriesBarChart({ groups, series, summary, formatValue, onGroupClick, activeKey = null, height = DEFAULT_HEIGHT }: SeriesBarChartProps) {
  const { token } = theme.useToken();
  // Recharts đọc khoá phẳng — trải `values` ra cùng tầng với nhãn
  const data = groups.map((group) => ({ key: group.key, label: group.label, title: group.title, ...group.values }));
  const clickable = Boolean(onGroupClick);

  return (
    <div role="img" aria-label={summary} style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          barGap={2}
          onClick={(state) => {
            const key = (state?.activePayload?.[0]?.payload as { key?: string } | undefined)?.key;
            if (key && onGroupClick) onGroupClick(key);
          }}
          style={{ cursor: clickable ? 'pointer' : 'default' }}
        >
          <CartesianGrid vertical={false} stroke={token.colorBorderSecondary} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: token.colorBorder }} tick={{ fill: token.colorTextSecondary, fontSize: token.fontSizeSM }} />
          <YAxis
            width={Y_AXIS_WIDTH}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatValue}
            tick={{ fill: token.colorTextSecondary, fontSize: token.fontSizeSM }}
          />
          <Tooltip
            cursor={{ fill: token.colorFillTertiary }}
            labelFormatter={(_label, payload) => (payload[0]?.payload as { title?: string } | undefined)?.title ?? ''}
            formatter={(value, name) => [formatValue(Number(value)), name]}
            contentStyle={{ borderRadius: token.borderRadius, borderColor: token.colorBorderSecondary, fontSize: token.fontSize }}
            itemStyle={{ color: token.colorText }}
          />
          {/* Chữ chú giải giữ màu chữ thường — ô màu bên cạnh mới mang màu chuỗi */}
          {series.length > 1 ? (
            <Legend iconType="square" wrapperStyle={{ fontSize: token.fontSizeSM }} formatter={(label) => <span style={{ color: token.colorText }}>{label}</span>} />
          ) : null}
          {series.map((item, index) => (
            <Bar key={item.key} dataKey={item.key} name={item.label} fill={seriesColor(index)} radius={[BAR_RADIUS, BAR_RADIUS, 0, 0]} isAnimationActive={false}>
              {/* Recharts chỉ nhận Cell là con trực tiếp của Bar, nên không tách thành phần riêng */}
              {activeKey ? data.map((row) => <Cell key={row.key} fill={seriesColor(index)} fillOpacity={row.key === activeKey ? 1 : DIMMED_OPACITY} />) : null}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

