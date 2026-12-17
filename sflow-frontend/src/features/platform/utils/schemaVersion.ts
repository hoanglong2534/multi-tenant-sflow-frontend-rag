/** Hiện phiên bản cấu trúc dữ liệu của doanh nghiệp dạng `V17`, dù máy chủ trả `17` hay đã kèm sẵn chữ `V`. */

/** Chữ hiện khi không có phiên bản cấu trúc. */
const MISSING_VERSION_TEXT = '—';

/**
 * Đổi phiên bản cấu trúc thành chữ hiện trên giao diện.
 * Ví dụ: `17` → `V17`, `V17` → `V17` (không thành `VV17`), `null` → `—`.
 */
export function formatSchemaVersion(version: string | null | undefined): string {
  const digits = version?.trim().replace(/^v/i, '');
  if (!digits) return MISSING_VERSION_TEXT;
  return `V${digits}`;
}
