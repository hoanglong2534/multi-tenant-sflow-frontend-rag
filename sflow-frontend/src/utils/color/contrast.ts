/** Tính độ tương phản giữa hai màu theo công thức của chuẩn trợ năng WCAG — dùng để nhắc khi màu chủ đạo khó đọc với chữ trắng. */

/** Độ tương phản tối thiểu để chữ thường đọc được trên nền màu. */
export const MIN_READABLE_CONTRAST = 4.5;

/** Mã màu dạng `#RRGGBB`. */
const HEX_COLOR = /^#([0-9A-Fa-f]{6})$/;

/** Đổi một kênh màu 0–255 sang độ sáng tuyến tính theo công thức sRGB. */
function linearChannel(value: number): number {
  const ratio = value / 255;
  return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
}

/**
 * Độ sáng tương đối của màu, 0 (đen) → 1 (trắng).
 * @returns `null` khi mã màu sai định dạng.
 */
export function relativeLuminance(hexColor: string): number | null {
  const match = HEX_COLOR.exec(hexColor);
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  const red = linearChannel((value >> 16) & 0xff);
  const green = linearChannel((value >> 8) & 0xff);
  const blue = linearChannel(value & 0xff);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/**
 * Độ tương phản giữa màu nền và chữ trắng, từ 1 (không phân biệt được) tới 21; làm tròn hai chữ số lẻ.
 * @returns `null` khi mã màu sai định dạng.
 */
export function contrastWithWhite(hexColor: string): number | null {
  const luminance = relativeLuminance(hexColor);
  if (luminance === null) return null;
  const WHITE_LUMINANCE = 1;
  const ratio = (WHITE_LUMINANCE + 0.05) / (luminance + 0.05);
  return Math.round(ratio * 100) / 100;
}
