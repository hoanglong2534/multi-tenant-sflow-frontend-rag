/**
 * Chữ chỉ trình đọc màn hình nghe thấy, mắt không thấy — ví dụ "Chưa đọc" thay cho chấm tròn màu, trạng thái bước thay cho
 * biểu tượng. Dùng khi thông tin chỉ được thể hiện bằng màu hay hình.
 */
import type { CSSProperties, ReactNode } from 'react';

/** Kiểu ẩn khỏi mắt mà vẫn nằm trong cây trợ năng. */
const VISUALLY_HIDDEN: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
};

/** Bọc chữ chỉ dành cho trình đọc màn hình. */
export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span style={VISUALLY_HIDDEN}>{children}</span>;
}
