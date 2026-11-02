/**
 * Dựng theme antd theo nhận diện của từng doanh nghiệp.
 * `ConfigProvider.theme.token.colorPrimary` CHÍNH LÀ cơ chế đổi màu theo doanh nghiệp — màu chủ đạo doanh nghiệp tự cấu hình
 * (máy chủ trả ở trang đăng nhập và sau đăng nhập) đi vào đây dưới dạng tham số.
 * Token chuyển động của antd lấy từ lib/motion/tokens.ts để modal, dropdown cùng nhịp với hiệu ứng tự viết;
 * người xem bật giảm chuyển động thì tắt hẳn chuyển động của antd (`motion: false`).
 * Trên điện thoại nút, ô nhập và nút chuyển trang cao 44 px để chạm bằng ngón tay không trượt; khối kết quả thu nhỏ tiêu đề và
 * biểu tượng.
 */
import type { ThemeConfig } from 'antd';

import { antdMotionTokens } from '@/lib/motion/tokens';

import { baseTheme, layoutSize, palette, PLATFORM_DEFAULT_PRIMARY } from './tokens';

/** Chiều cao nút, ô nhập cỡ nhỏ trên điện thoại (nút phụ trong bảng, chip lọc). */
const PHONE_CONTROL_HEIGHT_SM = 36;
/**
 * Khối kết quả (thanh toán xong, không có quyền, lỗi tải) trên điện thoại: tiêu đề 18 px, biểu tượng 56 px — cỡ mặc định
 * 24 px / 72 px làm câu báo dài chiếm nửa màn.
 */
const PHONE_RESULT = { titleFontSize: 18, iconFontSize: 56 };
/** Nút chuyển trang của bảng trên điện thoại: vuông 44 px như mọi vùng chạm khác (mặc định 32 px, bảng gọn 24 px). */
const PHONE_PAGINATION = { itemSize: layoutSize.touchTargetSize, itemSizeSM: layoutSize.touchTargetSize };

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
function resolvePrimaryColor(primaryColor: string | null | undefined): string {
  return primaryColor && HEX_COLOR.test(primaryColor) ? primaryColor : PLATFORM_DEFAULT_PRIMARY;
}

/** Tuỳ chọn dựng bộ giao diện antd cho một doanh nghiệp. */
interface ThemeOptions {
  /** Màu chủ đạo của doanh nghiệp; bỏ trống = mặc định nền tảng. */
  primaryColor?: string | null;
  /** true = người xem bật giảm chuyển động */
  reducedMotion?: boolean;
  /** true = đang xem trên điện thoại — nút, ô nhập cao hơn để dễ chạm. */
  isPhone?: boolean;
}

/**
 * Dựng theme antd: màu chủ đạo của doanh nghiệp, token chuyển động, tắt chuyển động khi người xem bật giảm chuyển động,
 * nút và ô nhập cao hơn trên điện thoại.
 */
export function buildTheme(options: ThemeOptions = {}): ThemeConfig {
  const colorPrimary = resolvePrimaryColor(options.primaryColor);
  return {
    ...baseTheme,
    token: {
      ...baseTheme.token,
      ...antdMotionTokens,
      motion: !options.reducedMotion,
      colorPrimary,
      ...(options.isPhone ? { controlHeight: layoutSize.touchTargetSize, controlHeightSM: PHONE_CONTROL_HEIGHT_SM } : {}),
    },
    components: {
      ...baseTheme.components,
      // Mục menu đang chọn: nền màu chủ đạo, chữ trắng — đúng mẫu Figma, đổi theo tenant
      Menu: { ...baseTheme.components?.Menu, itemSelectedBg: colorPrimary, itemSelectedColor: palette.onBrand },
      ...(options.isPhone
        ? { Result: { ...baseTheme.components?.Result, ...PHONE_RESULT }, Pagination: { ...baseTheme.components?.Pagination, ...PHONE_PAGINATION } }
        : {}),
    },
  };
}
