/**
 * Dựng theme antd theo nhận diện của từng doanh nghiệp.
 * `ConfigProvider.theme.token.colorPrimary` CHÍNH LÀ cơ chế đổi màu theo doanh nghiệp — màu chủ đạo doanh nghiệp tự cấu hình
 * (máy chủ trả ở trang đăng nhập và sau đăng nhập) đi vào đây dưới dạng tham số.
 * Token chuyển động của antd lấy từ lib/motion/tokens.ts để modal, dropdown cùng nhịp với hiệu ứng tự viết;
 * người xem bật giảm chuyển động thì tắt hẳn chuyển động của antd (`motion: false`).
 */
import type { ThemeConfig } from 'antd';

import { antdMotionTokens } from '@/lib/motion/tokens';

import { baseTheme, palette, PLATFORM_DEFAULT_PRIMARY } from './tokens';

/** Mã màu dạng `#RRGGBB` — 6 chữ số thập lục phân. */
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** Nhận diện cần cho khung giao diện; các cấu hình khác của doanh nghiệp không thuộc lớp theme. */
export interface Branding {
  /** Tên hiển thị của doanh nghiệp; `null` khi chưa cấu hình. */
  displayName: string | null;
  /** Địa chỉ logo; `null` khi chưa có. */
  logoUrl: string | null;
  /** Màu chủ đạo `#RRGGBB`; `null` = màu mặc định nền tảng. */
  primaryColor: string | null;
}

/** Trả màu chủ đạo hợp lệ: màu sai định dạng hoặc chưa cấu hình → màu mặc định nền tảng, không để giao diện vỡ. */
export function resolvePrimaryColor(primaryColor: string | null | undefined): string {
  return primaryColor && HEX_COLOR.test(primaryColor) ? primaryColor : PLATFORM_DEFAULT_PRIMARY;
}

/** Tuỳ chọn dựng bộ giao diện antd cho một doanh nghiệp. */
interface ThemeOptions {
  /** Màu chủ đạo của doanh nghiệp; bỏ trống = mặc định nền tảng. */
  primaryColor?: string | null;
  /** true = người xem bật giảm chuyển động */
  reducedMotion?: boolean;
}

/** Dựng theme antd: màu chủ đạo của doanh nghiệp, token chuyển động, tắt chuyển động khi người xem bật giảm chuyển động. */
export function buildTheme(options: ThemeOptions = {}): ThemeConfig {
  const colorPrimary = resolvePrimaryColor(options.primaryColor);
  return {
    ...baseTheme,
    token: { ...baseTheme.token, ...antdMotionTokens, motion: !options.reducedMotion, colorPrimary },
    components: {
      ...baseTheme.components,
      // Mục menu đang chọn: nền màu chủ đạo, chữ trắng — đúng mẫu Figma, đổi theo tenant
      Menu: { ...baseTheme.components?.Menu, itemSelectedBg: colorPrimary, itemSelectedColor: palette.onBrand },
    },
  };
}
