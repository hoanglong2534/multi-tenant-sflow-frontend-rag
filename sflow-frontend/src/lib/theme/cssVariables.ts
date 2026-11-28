/**
 * Ghi vài màu của tokens.ts và màu chủ đạo của doanh nghiệp thành biến CSS trên <html> — chỉ cho motion.css và
 * responsive.css (pseudo-element, `position: sticky` theo khổ màn không viết được bằng CSS-in-JS của antd). Không thêm màu mới ở đây: màu nền lấy từ tokens.ts,
 * màu chủ đạo lấy từ chính bộ giao diện antd đang dùng.
 */
import { theme, type ThemeConfig } from 'antd';

import { elevation, palette } from './tokens';

/** Ghi các màu nền, viền, bóng dùng cho motion.css và responsive.css thành biến `--sflow-*` trên <html>. */
export function applyThemeCssVariables(): void {
  const style = document.documentElement.style;
  style.setProperty('--sflow-surface', palette.bgContainer);
  style.setProperty('--sflow-surface-glass', elevation.surfaceGlass);
  style.setProperty('--sflow-shadow-raised', elevation.raised);
  style.setProperty('--sflow-shadow-raised-up', elevation.raisedUp);
  style.setProperty('--sflow-border', palette.border);
}

/**
 * Ghi màu chủ đạo (`--sflow-accent`) và nền nhạt của nó (`--sflow-accent-soft`) theo bộ giao diện antd đang dùng —
 * gọi lại mỗi khi màu chủ đạo đổi (đăng nhập vào doanh nghiệp khác, doanh nghiệp đổi màu).
 */
export function applyAccentCssVariables(config: ThemeConfig): void {
  const token = theme.getDesignToken(config);
  const style = document.documentElement.style;
  style.setProperty('--sflow-accent', token.colorPrimary);
  style.setProperty('--sflow-accent-soft', token.colorPrimaryBg);
}
