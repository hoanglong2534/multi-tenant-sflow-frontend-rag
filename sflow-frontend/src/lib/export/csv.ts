/**
 * Dựng tệp CSV UTF-8 có BOM ở trình duyệt (Excel mở được, hiện đúng dấu tiếng Việt) — dùng cho tệp giao diện tự sinh như
 * danh sách dòng lỗi khi nhập nhân viên, và cho các điểm cuối "xuất danh sách" ở chế độ mock.
 */
import type { DownloadedFile } from '@/lib/api/download';

/** Một ô CSV: bọc ngoặc kép khi có dấu phẩy, ngoặc kép hoặc xuống dòng; `null` thành ô trống. */
function csvCell(value: string | number | null): string {
  const text = value === null ? '' : String(value);
  const needsQuotes = /[",\n]/.test(text);
  return needsQuotes ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Ghép dòng tiêu đề và các dòng dữ liệu thành một tệp CSV tải về được. */
export function toCsvFile(header: string[], rows: (string | number | null)[][], filename: string): DownloadedFile {
  const lines = [header, ...rows].map((cells) => cells.map(csvCell).join(','));
  const csv = lines.join('\r\n');
  // BOM ở đầu để Excel nhận ra UTF-8 và hiện đúng dấu tiếng Việt
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
  return { blob, filename };
}
