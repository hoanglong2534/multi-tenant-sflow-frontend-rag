/**
 * Nhận diện theo tenant ở phía trình duyệt (FR-27, ADR-06, 04 §5.6).
 * `ConfigProvider.theme.token.colorPrimary` CHÍNH LÀ cơ chế đổi màu theo tenant — màu đi từ
 * `tenant_settings.primary_color` (EP-04-08 trước đăng nhập, EP-04-15 sau đăng nhập) vào đây dưới dạng tham số.
 */
import type { ThemeConfig } from 'antd';

import { baseTheme, palette, PLATFORM_DEFAULT_PRIMARY } from './tokens';

/** Mã màu 6 chữ số thập lục phân — đúng ràng buộc của 02 SCR-08 mục d */
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** Nhận diện cần cho khung giao diện; các trường khác của tenant_settings không thuộc lớp theme */
export interface Branding {
  displayName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
}

/** Màu sai định dạng hoặc chưa cấu hình → mặc định nền tảng, không để giao diện vỡ (02 SCR-08 mục f) */
export function resolvePrimaryColor(primaryColor: string | null | undefined): string {
  return primaryColor && HEX_COLOR.test(primaryColor) ? primaryColor : PLATFORM_DEFAULT_PRIMARY;
}

export function buildTheme(branding?: Pick<Branding, 'primaryColor'> | null): ThemeConfig {
  const colorPrimary = resolvePrimaryColor(branding?.primaryColor);
  return {
    ...baseTheme,
    token: { ...baseTheme.token, colorPrimary },
    components: {
      ...baseTheme.components,
      // Mục menu đang chọn: nền màu chủ đạo, chữ trắng — đúng mẫu Figma, đổi theo tenant
      Menu: { ...baseTheme.components?.Menu, itemSelectedBg: colorPrimary, itemSelectedColor: palette.onBrand },
    },
  };
}
