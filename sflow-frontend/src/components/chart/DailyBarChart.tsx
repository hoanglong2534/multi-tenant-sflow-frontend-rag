/**
 * Biểu đồ cột theo ngày (bọc thư viện Recharts) — mỗi ngày một cột, rê chuột hiện số của ngày đó. Màu lấy từ theme của
 * antd để cùng tông với giao diện. Trình đọc màn hình nhận một câu tóm tắt thay cho hình. Dùng ở trang Mức dùng trợ lý;
 * các trang báo cáo dùng lại.
 */
import { theme } from 'antd';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Một cột của biểu đồ. */
export interface DailyBarPoint {
  /** Nhãn dưới cột, ví dụ `05` (ngày). */
  label: string;
  /** Chữ đầy đủ hiện trong chú giải khi rê chuột, ví dụ `05/10/2026`. */
  title: string;
  /** Giá trị của cột. */
  value: number;
}

/** Props của `DailyBarChart`. */
interface DailyBarChartProps {
  /** Các cột theo thứ tự ngày. */
  data: DailyBarPoint[];
  /** Tên giá trị trong chú giải, ví dụ "Lượt hỏi". */
  valueLabel: string;
  /** Câu tóm tắt cho trình đọc màn hình, ví dụ tổng và ngày cao nhất. */
  summary: string;
  /** Định dạng số theo ngôn ngữ giao diện. */
  formatValue: (value: number) => string;
  /** Chiều cao, điểm ảnh. */
  height?: number;
}

const DEFAULT_HEIGHT = 220;
/** Bề rộng trục số bên trái, điểm ảnh. */
const Y_AXIS_WIDTH = 44;

/** Biểu đồ cột theo ngày. */
export function DailyBarChart({ data, valueLabel, summary, formatValue, height = DEFAULT_HEIGHT }: DailyBarChartProps) {
  const { token } = theme.useToken();
  return (
    <div role="img" aria-label={summary} style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
            labelFormatter={(_label, payload) => (payload[0]?.payload as DailyBarPoint | undefined)?.title ?? ''}
            formatter={(value) => [formatValue(Number(value)), valueLabel]}
            contentStyle={{ borderRadius: token.borderRadius, borderColor: token.colorBorderSecondary, fontSize: token.fontSize }}
          />
          <Bar dataKey="value" fill={token.colorInfo} radius={[token.borderRadiusXS, token.borderRadiusXS, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
