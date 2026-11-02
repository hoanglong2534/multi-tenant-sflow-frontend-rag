/**
 * Tệp token tập trung — nơi DUY NHẤT trong mã nguồn được viết mã màu, cỡ chữ, kích thước khung.
 *
 * Giá trị rút từ tệp Figma mẫu `DATN`: Figma quyết phần THỊ GIÁC; nội dung và hành vi theo tài liệu đặc tả.
 *
 * Màu chủ đạo ở đây chỉ là MẶC ĐỊNH CỦA NỀN TẢNG. Doanh nghiệp đổi được ở trang Nhận diện doanh nghiệp; màu đó
 * đi vào ConfigProvider qua `buildTheme()` ở tenantTheme.ts.
 * Thành phần KHÔNG được đọc `palette` để tô màu chủ đạo — dùng token của antd (`theme.useToken()`).
 */
import type { ThemeConfig } from 'antd';

/** Bảng màu của nền tảng. Thành phần tô màu chủ đạo bằng token của antd, không đọc thẳng `brand`. */
export const palette = {
  /** Màu chủ đạo mặc định của nền tảng — doanh nghiệp ghi đè được. */
  brand: '#C8102E',
  brandSoft: '#FEE2E2',
  /** Chữ trên nền màu chủ đạo */
  onBrand: '#FFFFFF',

  // Thang xám Slate — chữ các cấp, viền, nền
  text: '#0F172A',
  textSecondary: '#475569',
  textTertiary: '#64748B',
  textQuaternary: '#94A3B8',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  bgLayout: '#F8FAFC',
  bgContainer: '#FFFFFF',
  bgSubtle: '#F1F5F9',

  // Màu trạng thái
  success: '#10B981',
  successSoft: '#D1FAE5',
  /** Chữ màu thành công trên nền nhạt — đậm hơn `success` để đủ tương phản đọc được (≥ 4,5 : 1). */
  successText: '#047857',
  warning: '#F59E0B',
  warningSoft: '#FEF3C7',
  /** Chữ màu chờ / cảnh báo trên nền nhạt — vàng của mẫu Figma quá nhạt để làm chữ (tương phản chỉ ~2 : 1). */
  warningText: '#B45309',
  error: '#C8102E',
  errorSoft: '#FEE2E2',
  link: '#2563EB',
} as const;

/** Bóng và nền kính mờ — dùng cho thanh trên khi nội dung cuộn dưới nó (motion.css đọc qua biến CSS). */
export const elevation = {
  /** Bóng nhẹ hai lớp, màu lấy từ `palette.text` (#0F172A) */
  raised: '0 1px 2px rgb(15 23 42 / 4%), 0 4px 12px rgb(15 23 42 / 6%)',
  /** Bóng hắt lên trên của thanh nút dính đáy màn trên điện thoại — cùng màu với `raised`. */
  raisedUp: '0 -4px 12px rgb(15 23 42 / 6%)',
  /** Nền thẻ còn 82% độ đặc để thấy được lớp mờ phía sau */
  surfaceGlass: `color-mix(in srgb, ${palette.bgContainer} 82%, transparent)`,
} as const;

/** Màu chủ đạo dùng khi tenant chưa cấu hình, khi chưa đăng nhập, và ở phạm vi nền tảng */
export const PLATFORM_DEFAULT_PRIMARY: string = palette.brand;

/** Kích thước khung đo từ Figma (màn 1920×1080) */
export const layoutSize = {
  siderWidth: 240,
  headerHeight: 72,
  /** Bề rộng tối đa của thẻ đăng nhập. */
  authCardMaxWidth: 420,
  /** Màn hẹp hơn mức này thì menu bên chuyển thành ngăn kéo. */
  mobileBreakpoint: 768,
  /** Màn chỉ dành cho máy tính hoạt động đúng từ bề rộng này; hẹp hơn thì hiện dải báo khuyên dùng máy tính. */
  desktopMinWidth: 1280,
  /** Cạnh nhỏ nhất của nút, ô nhập trên điện thoại — đủ lớn để chạm bằng ngón tay. */
  touchTargetSize: 44,
  /** Ô tìm kiếm trên thanh trên (Figma) */
  topBarSearchWidth: 280,
  /** Thanh tiến trình của màn chờ khởi động. */
  bootProgressWidth: 160,
  bootProgressHeight: 3,
  /** Bảng thả xuống của chuông — 10 thông báo mới nhất. */
  bellPanelWidth: 400,
  bellPanelMaxHeight: 560,
  /** Ô lọc chọn nhiều giá trị trên thanh lọc của màn danh sách */
  filterSelectWidth: 280,
} as const;

const fontFamily =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/** Theme gốc của nền tảng. Không dùng trực tiếp — luôn đi qua buildTheme() để nhận màu của tenant. */
export const baseTheme: ThemeConfig = {
  token: {
    colorPrimary: palette.brand,
    colorSuccess: palette.success,
    colorWarning: palette.warning,
    colorError: palette.error,
    colorInfo: palette.link,
    colorLink: palette.link,

    colorText: palette.text,
    colorTextSecondary: palette.textSecondary,
    colorTextTertiary: palette.textTertiary,
    colorTextQuaternary: palette.textQuaternary,
    // Chữ gợi ý trong ô nhập mặc định lấy màu xám nhạt nhất (tương phản 2,56 : 1) — dùng xám cấp ba cho dễ đọc
    colorTextPlaceholder: palette.textTertiary,
    colorSuccessText: palette.successText,
    colorWarningText: palette.warningText,
    colorBorder: palette.border,
    colorBorderSecondary: palette.border,
    colorBgLayout: palette.bgLayout,
    colorBgContainer: palette.bgContainer,
    colorFillAlter: palette.bgSubtle,

    fontFamily,
    fontSize: 14,
    fontSizeSM: 12,
    fontSizeLG: 16,
    fontSizeHeading1: 32,
    fontSizeHeading2: 28,
    fontSizeHeading3: 26,
    fontSizeHeading4: 20,
    fontSizeHeading5: 16,

    borderRadius: 8,
    borderRadiusSM: 6,
    borderRadiusLG: 12,

    // Vùng chạm đủ lớn cho màn dùng trên điện thoại (nút chính cần ≥ 44 px)
    controlHeight: 40,
    controlHeightLG: 48,
    controlHeightSM: 32,

    wireframe: false,
  },
  components: {
    Layout: {
      siderBg: palette.bgContainer,
      headerBg: palette.bgContainer,
      headerHeight: layoutSize.headerHeight,
      headerPadding: '0 32px',
      bodyBg: palette.bgLayout,
    },
    Menu: {
      itemHeight: 44,
      itemBorderRadius: 8,
      itemMarginInline: 16,
      itemColor: palette.textSecondary,
      itemSelectedColor: palette.onBrand,
      itemBg: palette.bgContainer,
    },
    Card: {
      borderRadiusLG: 12,
    },
    Table: {
      headerBg: palette.bgSubtle,
      headerColor: palette.textSecondary,
    },
  },
};
