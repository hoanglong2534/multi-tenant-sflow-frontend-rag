/**
 * Kiểu nội dòng cho hiệu ứng vẽ nét: đặt thứ tự của một đường trong hình để các đường vẽ lần lượt (biến CSS
 * `--sflow-draw-index`, đọc ở mục "Vẽ nét" của lib/motion/motion.css).
 */
import type { CSSProperties } from 'react';

/** Kiểu nội dòng mang thứ tự vẽ của một đường, đếm từ 0. */
export function drawIndexStyle(index: number): CSSProperties {
  return { '--sflow-draw-index': index } as CSSProperties;
}
