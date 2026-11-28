/**
 * Ghi nhớ hiệu ứng nào đã chạy trong lần tải trang này — cho hiệu ứng chỉ nên chạy một lần dù thành phần gắn lại nhiều lần
 * (khẩu hiệu, minh hoạ dùng chung cho mọi màn trước đăng nhập). Tải lại trang thì xoá hết.
 */

/** Các khoá đã chạy. */
const playedKeys = new Set<string>();

/** `true` khi hiệu ứng mang khoá này chưa chạy lần nào; không có khoá thì luôn `true` (chạy mỗi lần gắn). */
export function shouldPlayOnce(key: string | undefined): boolean {
  return key === undefined || !playedKeys.has(key);
}

/** Đánh dấu hiệu ứng mang khoá này đã chạy; không có khoá thì bỏ qua. */
export function markPlayedOnce(key: string | undefined): void {
  if (key !== undefined) playedKeys.add(key);
}
