/** Gợi ý mã, tên đăng nhập và mã trường từ tên tiếng Việt: bỏ dấu, bỏ ký tự lạ — dùng ở trang vai trò, hồ sơ nhân viên, trình dựng mẫu đơn. */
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

/** Độ dài mã trường mẫu đơn tối đa. */
const FIELD_KEY_MAX = 50;

/**
 * Gợi ý mã trường mẫu đơn từ nhãn: chữ thường không dấu, các từ nối bằng `_`, ví dụ `"Số ngày nghỉ"` → `"so_ngay_nghi"`.
 * Mã phải bắt đầu bằng chữ nên nhãn mở đầu bằng số được thêm tiền tố `truong_`.
 * @returns chuỗi rỗng khi nhãn không có chữ hoặc số nào.
 */
export function suggestFieldKey(label: string): string {
  const words = normalizeText(label).match(/[a-z0-9]+/g) ?? [];
  const key = words.join('_');
  if (key === '') return '';
  const startsWithLetter = /^[a-z]/.test(key);
  return (startsWithLetter ? key : `truong_${key}`).slice(0, FIELD_KEY_MAX);
}
