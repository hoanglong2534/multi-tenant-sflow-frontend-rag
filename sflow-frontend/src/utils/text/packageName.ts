/**
 * Tên gói dịch vụ trong câu tiếng Việt. Câu dịch viết `{{tenGoi, goi}}` thay vì "Gói {{tenGoi}}": tên gói đặt sẵn chữ
 * "Gói" (ví dụ "Gói Tiêu chuẩn" trên máy chủ thật) thì giữ nguyên, tên chưa có (ví dụ "Doanh nghiệp") thì thêm vào —
 * tránh câu thành "Gói Gói Tiêu chuẩn".
 */

/** Tên định dạng đăng ký với i18next và dùng trong câu dịch: `{{tenGoi, goi}}`. */
export const PACKAGE_NAME_FORMAT = 'goi';

/** Tên gói đã bắt đầu bằng chữ "gói" (không phân biệt hoa thường) thì giữ nguyên; chưa có thì thêm "Gói " phía trước. */
export function packageNameWithWord(name: string): string {
  const trimmed = name.trim();
  return /^gói(\s|$)/iu.test(trimmed) ? trimmed : `Gói ${trimmed}`;
}
