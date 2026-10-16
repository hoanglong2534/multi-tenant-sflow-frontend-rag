/** So khớp từ khoá tìm kiếm không phân biệt hoa thường và dấu tiếng Việt — dùng cho ô tìm lọc ngay trên trình duyệt. */

/** Bỏ dấu tiếng Việt và đổi về chữ thường, ví dụ `"Phòng Kế toán"` → `"phong ke toan"`. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** `true` khi từ khoá rỗng, hoặc ít nhất một trường chứa từ khoá (không phân biệt hoa thường và dấu). */
export function matchesQuery(q: string | undefined, ...fields: (string | null | undefined)[]): boolean {
  const needle = normalizeText(q?.trim() ?? '');
  if (!needle) {
    return true;
  }
  return fields.some((field) => field && normalizeText(field).includes(needle));
}
