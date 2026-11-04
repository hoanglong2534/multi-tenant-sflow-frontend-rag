/** Đọc khoá đối tượng (số nguyên dương) từ địa chỉ trang — dùng chung cho mọi trang chi tiết, trang sửa. */

/**
 * Đọc một khoá số từ tham số đường dẫn hoặc tham số truy vấn.
 * @returns số nguyên dương; `null` khi không có hoặc sai dạng (`abc`, `0`, `-1`) — trang hiện "không tìm thấy", không gọi máy chủ.
 */
export function parseId(raw: string | null | undefined): number | null {
  const id = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}
