/**
 * Dấu tích thành công tự vẽ: vòng tròn vẽ dần rồi tới dấu tích (lớp `sflow-draw` ở lib/motion/motion.css, CSS thuần).
 * Dùng làm biểu tượng của hộp báo thành công và của trang kết quả thành công. Màu theo màu "thành công" của giao diện.
 */
import { theme } from 'antd';
import type { CSSProperties } from 'react';

import { drawIndexStyle } from '@/lib/motion';

/** Cỡ biểu tượng của trang kết quả (`Result` của antd), điểm ảnh. */
export const RESULT_ICON_SIZE = 72;

/** Tham số của dấu tích. */
interface DrawnCheckProps {
  /** Cạnh của hình, điểm ảnh; bỏ trống = bằng cỡ chữ đang dùng (để đứng trong dòng như một biểu tượng). */
  size?: number;
  /** antd gắn lớp biểu tượng của hộp báo vào đây khi dùng làm `icon` của `Alert`. */
  className?: string;
  /** Kiểu bổ sung (antd truyền khi dùng làm biểu tượng). */
  style?: CSSProperties;
}

/** Hình vòng tròn + dấu tích, vẽ dần khi gắn; giảm chuyển động thì chỉ hiện dần. */
export function DrawnCheck({ size, className, style }: DrawnCheckProps) {
  const { token } = theme.useToken();
  const side = size ?? '1em';
  const classNames = ['sflow-draw-play', className].filter(Boolean).join(' ');
  return (
    <svg
      viewBox="0 0 24 24"
      width={side}
      height={side}
      className={classNames}
      style={{ color: token.colorSuccess, flexShrink: 0, ...style }}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-testid="drawn-check"
    >
      <path className="sflow-draw" pathLength={1} d="M12 2.5 a9.5 9.5 0 1 1 0 19 a9.5 9.5 0 1 1 0 -19" style={drawIndexStyle(0)} />
      <path className="sflow-draw" pathLength={1} d="M7.5 12.5 l3 3 l6 -6.5" style={drawIndexStyle(3)} />
    </svg>
  );
}
