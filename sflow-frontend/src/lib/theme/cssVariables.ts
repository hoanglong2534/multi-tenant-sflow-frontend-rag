/**
 * Ghi vài màu nền của tokens.ts thành biến CSS trên <html> — chỉ cho motion.css (pseudo-element không viết được
 * bằng CSS-in-JS của antd). Không thêm màu mới ở đây: mọi giá trị lấy từ tokens.ts.
 */
import { elevation, palette } from './tokens';

/** Ghi các màu nền dùng cho motion.css thành biến `--sflow-*` trên <html>. */
export function applyThemeCssVariables(): void {
  const style = document.documentElement.style;
  style.setProperty('--sflow-surface', palette.bgContainer);
  style.setProperty('--sflow-surface-glass', elevation.surfaceGlass);
  style.setProperty('--sflow-shadow-raised', elevation.raised);
  style.setProperty('--sflow-layout-bg', palette.bgLayout);
}
