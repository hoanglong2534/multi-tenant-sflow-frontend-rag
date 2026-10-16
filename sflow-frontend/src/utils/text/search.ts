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

/** Một đoạn chữ sau khi tách theo từ khoá: `match` = đoạn khớp từ khoá, cần tô nổi. */
export interface TextSegment {
  /** Nội dung đoạn, giữ nguyên dấu như chữ gốc. */
  text: string;
  /** `true` khi đoạn này khớp từ khoá. */
  match: boolean;
}

/**
 * Tách chữ thành các đoạn khớp và không khớp từ khoá (không phân biệt hoa thường và dấu) để tô nổi chỗ khớp.
 * Bỏ dấu TỪNG KÝ TỰ để vị trí trong chữ đã bỏ dấu trùng vị trí trong chữ gốc.
 * @returns một đoạn không khớp duy nhất khi từ khoá rỗng hoặc không khớp.
 */
export function splitByMatch(text: string, q: string | undefined): TextSegment[] {
  const needle = normalizeText(q?.trim() ?? '');
  if (!needle) return [{ text, match: false }];
  const haystack = [...text].map((char) => normalizeText(char).charAt(0) || char).join('');
  const segments: TextSegment[] = [];
  let cursor = 0;
  let found = haystack.indexOf(needle, cursor);
  while (found >= 0) {
    if (found > cursor) segments.push({ text: text.slice(cursor, found), match: false });
    segments.push({ text: text.slice(found, found + needle.length), match: true });
    cursor = found + needle.length;
    found = haystack.indexOf(needle, cursor);
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}
