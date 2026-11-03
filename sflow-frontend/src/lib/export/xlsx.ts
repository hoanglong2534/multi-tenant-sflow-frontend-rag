/**
 * Dựng tệp Excel (.xlsx) ở trình duyệt: mỗi bảng một trang tính, dòng tiêu đề in đậm có nền và đứng yên khi cuộn, cột rộng
 * theo nội dung, số giữ kiểu số, chữ giữ nguyên (số điện thoại không mất số 0 đầu). Dùng cho tệp giao diện tự sinh — danh
 * sách dòng lỗi khi nhập nhân viên — và các điểm cuối "xuất danh sách" ở chế độ mock. Thư viện ghi được nạp lười khi cần,
 * không vào gói tải đầu.
 */
import type { DownloadedFile } from '@/lib/api/download';

/** Giá trị một ô: chữ, số, hoặc ô trống (`null`). */
export type XlsxCell = string | number | null;

/** Một trang tính của tệp. */
export interface XlsxSheet {
  /** Tên trang tính, hiện ở thẻ dưới đáy Excel. Ký tự Excel không nhận được bỏ, dài quá 31 ký tự thì cắt. */
  name: string;
  /** Dòng tiêu đề cột. */
  header: string[];
  /** Các dòng dữ liệu, cùng thứ tự cột với `header`. */
  rows: XlsxCell[][];
}

/** Bề rộng cột hẹp nhất và rộng nhất, đơn vị ký tự của Excel. */
const MIN_COLUMN_WIDTH = 8;
const MAX_COLUMN_WIDTH = 60;
/** Khoảng chừa thêm ngoài độ dài chữ dài nhất của cột. */
const COLUMN_PADDING = 2;
/** Nền của dòng tiêu đề — xám nhạt của bảng màu giao diện. */
const HEADER_BACKGROUND = '#F1F5F9';
/** Excel giới hạn tên trang tính 31 ký tự. */
const SHEET_NAME_MAX_LENGTH = 31;
/** Ký tự Excel không cho dùng trong tên trang tính. */
const SHEET_NAME_FORBIDDEN = /[:\\/?*[\]]/g;
/** Kiểu nội dung của tệp .xlsx. */
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Độ dài dòng dài nhất của một ô khi in ra (ô nhiều dòng tính theo dòng dài nhất). */
function displayLength(value: XlsxCell): number {
  if (value === null) return 0;
  return Math.max(...String(value).split('\n').map((line) => line.length));
}

/** Bề rộng từng cột theo chữ dài nhất của cột đó, kể cả tiêu đề, kẹp trong khoảng hẹp nhất – rộng nhất. */
function columnWidths(sheet: XlsxSheet): { width: number }[] {
  return sheet.header.map((title, column) => {
    const longest = Math.max(displayLength(title), ...sheet.rows.map((row) => displayLength(row[column] ?? null)));
    const width = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, longest + COLUMN_PADDING));
    return { width };
  });
}

/** Tên trang tính hợp lệ với Excel. */
function sheetName(name: string): string {
  const cleaned = name.replace(SHEET_NAME_FORBIDDEN, ' ').trim();
  return (cleaned || 'Sheet').slice(0, SHEET_NAME_MAX_LENGTH);
}

/** Một ô dữ liệu: số giữ kiểu số; chữ dài hơn cột rộng nhất hoặc có xuống dòng thì cho xuống dòng trong ô. */
function dataCell(value: XlsxCell) {
  if (value === null) return null;
  if (typeof value === 'number') return { value, type: Number };
  const wraps = value.includes('\n') || value.length > MAX_COLUMN_WIDTH;
  return { value, type: String, wrap: wraps, alignVertical: 'top' as const };
}

/** Dựng các trang tính thành tệp .xlsx tải về được. */
export async function toXlsxFile(sheets: XlsxSheet[], filename: string): Promise<DownloadedFile> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const workbook = sheets.map((sheet) => {
    const headerRow = sheet.header.map((title) => ({
      value: title,
      type: String,
      fontWeight: 'bold' as const,
      backgroundColor: HEADER_BACKGROUND,
      wrap: true,
      alignVertical: 'center' as const,
    }));
    return {
      data: [headerRow, ...sheet.rows.map((row) => row.map(dataCell))],
      sheet: sheetName(sheet.name),
      columns: columnWidths(sheet),
      stickyRowsCount: 1,
    };
  });
  const generated = await writeXlsxFile(workbook).toBlob();
  const blob = generated.type === XLSX_MIME ? generated : new Blob([generated], { type: XLSX_MIME });
  return { blob, filename };
}
