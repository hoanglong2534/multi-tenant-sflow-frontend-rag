/** Kiểu dữ liệu nhận diện doanh nghiệp (logo, màu chủ đạo, tên hiển thị) cho trang Nhận diện doanh nghiệp và lớp gọi API. */

/** Đuôi tệp logo được nhận. */
export const LOGO_EXTENSIONS = ['png', 'jpg', 'jpeg', 'svg'] as const;
/** Dung lượng logo tối đa, đơn vị MB. */
export const LOGO_MAX_MB = 1;
/** Cạnh dài nhất của logo, đơn vị điểm ảnh. */
export const LOGO_MAX_EDGE_PX = 1024;

/** Cấu hình nhận diện đọc về để sửa. */
export interface BrandingSettings {
  /** Địa chỉ logo; `null` = logo mặc định của nền tảng. */
  logoUrl: string | null;
  /** Màu chủ đạo `#RRGGBB`; `null` = màu mặc định của nền tảng. */
  primaryColor: string | null;
  /** Tên hiển thị; `null` = dùng tên pháp lý. */
  displayName: string | null;
  /** Tên pháp lý của doanh nghiệp — chỉ đọc, dùng khi chưa đặt tên hiển thị. */
  tenantName: string;
}

/** Dữ liệu gửi lên khi lưu màu và tên hiển thị. */
export interface BrandingInput {
  /** Màu chủ đạo `#RRGGBB`; `null` = dùng màu mặc định. */
  primaryColor: string | null;
  /** Tên hiển thị 3–200 ký tự; `null` = dùng tên pháp lý. */
  displayName: string | null;
}

/** Cấu hình sau khi lưu. */
export interface BrandingSaveResult extends BrandingSettings {
  /** Độ tương phản của màu chủ đạo với chữ trắng; dưới 4.5 vẫn lưu nhưng giao diện nhắc. `null` khi dùng màu mặc định. */
  contrastRatio: number | null;
}
