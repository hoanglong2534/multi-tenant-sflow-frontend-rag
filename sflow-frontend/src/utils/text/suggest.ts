/** Gợi ý mã và tên đăng nhập từ tên tiếng Việt: bỏ dấu, bỏ ký tự lạ — dùng ở trang cấu hình vai trò và hồ sơ nhân viên. */
import { normalizeText } from './search';

/** Độ dài mã vai trò tối đa. */
const CODE_MAX = 30;
/** Độ dài tên đăng nhập tối đa. */
const USERNAME_MAX = 50;

/**
 * Gợi ý mã viết hoa từ một tên, các từ nối bằng `_`, ví dụ `"Kế toán trưởng"` → `"KE_TOAN_TRUONG"`.
 * @returns chuỗi rỗng khi tên không có chữ hoặc số nào.
 */
export function suggestCode(name: string, maxLength = CODE_MAX): string {
  const words = normalizeText(name).match(/[a-z0-9]+/g) ?? [];
  return words.join('_').toUpperCase().slice(0, maxLength);
}

/**
 * Gợi ý tên đăng nhập từ họ tên: tên gọi viết liền với chữ cái đầu của họ và tên đệm, ví dụ `"Trần Thị Bình"` → `"binhtt"`.
 * @returns chuỗi rỗng khi họ tên không có chữ nào.
 */
export function suggestUsername(fullName: string): string {
  const words = normalizeText(fullName).match(/[a-z0-9]+/g) ?? [];
  const givenName = words[words.length - 1] ?? '';
  const initials = words
    .slice(0, -1)
    .map((word) => word.charAt(0))
    .join('');
  return `${givenName}${initials}`.slice(0, USERNAME_MAX);
}
