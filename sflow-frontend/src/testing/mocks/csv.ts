/**
 * Dựng tệp CSV cho các điểm cuối "xuất danh sách" ở mock (EP-02-02, EP-03-26…). Máy chủ thật trả xlsx bằng Apache POI
 * (07 §1.10); mock trả CSV UTF-8 có BOM để Excel mở được và hiện đúng dấu tiếng Việt.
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
