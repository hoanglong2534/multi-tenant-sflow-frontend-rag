/**
 * Điều kiện tệp của kho tri thức, dùng chung cho trang tải tài liệu và máy chủ mock: chỉ nhận PDF, DOCX, TXT, XLSX xác
 * định theo NỘI DUNG THẬT của tệp (không theo đuôi), tối đa 20 MB mỗi tệp, 10 tệp và 100 MB mỗi lượt, PDF tối đa 300 trang,
 * tệp rỗng bị từ chối. Kiểm ở trình duyệt chỉ để báo lỗi sớm — máy chủ thật kiểm lại.
 */
import type { KnowledgeFileType } from '@/types/enums';
import { BYTES_PER_MB } from '@/utils/file/fileSize';


/** Dung lượng tối đa một tệp, byte. */
export const KNOWLEDGE_MAX_FILE_BYTES = 20 * BYTES_PER_MB;
/** Số tệp tối đa một lượt tải. */
export const KNOWLEDGE_MAX_FILES = 10;
/** Tổng dung lượng tối đa một lượt tải, byte. */
export const KNOWLEDGE_MAX_BATCH_BYTES = 100 * BYTES_PER_MB;
/** Số trang tối đa của một tệp PDF. */
export const KNOWLEDGE_MAX_PDF_PAGES = 300;
/** Đuôi tệp được nhận, chữ thường, kèm dấu chấm. */
export const KNOWLEDGE_EXTENSIONS = ['.pdf', '.docx', '.txt', '.xlsx'] as const;
/** Độ dài tên tài liệu, ký tự. */
export const DOC_NAME_MIN = 3;
/** Độ dài tối đa tên tài liệu, ký tự. */
export const DOC_NAME_MAX = 255;
/** Độ dài tối đa mô tả tài liệu, ký tự. */
export const DOC_DESCRIPTION_MAX = 1000;

/** Loại tệp ứng với từng đuôi. */
const TYPE_OF_EXTENSION: Record<string, KnowledgeFileType> = { '.pdf': 'PDF', '.docx': 'DOCX', '.txt': 'TXT', '.xlsx': 'XLSX' };
/** Số byte đầu của tệp TXT được đọc để kiểm có phải chữ không. */
const TEXT_SNIFF_BYTES = 64 * 1024;
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d];
/** Mỗi trang của tệp PDF là một đối tượng `/Type /Page` (khác `/Pages` là nút gom trang). */
const PDF_PAGE_PATTERN = /\/Type\s*\/Page(?![a-zA-Z])/g;

/** Lý do một tệp bị loại: sai loại · quá dung lượng · tệp rỗng · PDF quá số trang. */
export type KnowledgeFileIssue = 'TYPE' | 'SIZE' | 'EMPTY' | 'PAGES';

/** Kết quả kiểm một tệp. */
export interface KnowledgeFileInspection {
  /** Loại tệp xác định theo nội dung; `null` khi không nhận ra. */
  fileType: KnowledgeFileType | null;
  /** Đuôi thật để báo lỗi, ví dụ `mp4` hoặc `pdf`; theo đuôi tên tệp khi không nhận ra nội dung. */
  actualExtension: string;
  /** Số trang của tệp PDF; `null` với loại khác. */
  pageCount: number | null;
  /** `true` khi tệp PDF có phông chữ (có lớp chữ chọn được); tệp chỉ chứa ảnh quét thì không có. Loại khác luôn `true`. */
  hasText: boolean;
  /** Lý do bị loại; `null` khi tệp hợp lệ. */
  issue: KnowledgeFileIssue | null;
}

/** Đuôi tệp chữ thường kèm dấu chấm, ví dụ `.pdf`; không có đuôi thì chuỗi rỗng. */
function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot).toLowerCase();
}

/** Tên tài liệu gợi ý từ tên tệp: bỏ đuôi, thay gạch dưới bằng khoảng trắng, gộp khoảng trắng thừa. */
export function docNameFromFile(fileName: string): string {
  const extension = extensionOf(fileName);
  const base = extension ? fileName.slice(0, -extension.length) : fileName;
  return base.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DOC_NAME_MAX);
}

/** `true` khi dãy byte bắt đầu bằng chữ ký cho trước. */
function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

/** Đọc dãy byte thành chuỗi một byte một ký tự — đủ để tìm tên mục trong tệp nén và từ khoá trong tệp PDF. */
function asLatin1(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

/** `true` khi dãy byte là chữ UTF-8 hợp lệ và không có byte 0 (tệp nhị phân thường có). */
function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    // Phần cuối có thể cắt giữa một ký tự nhiều byte — `stream: true` cho phép phần dở dang đó
    new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });
    return true;
  } catch {
    // Byte không phải UTF-8 hợp lệ → không phải tệp chữ
    return false;
  }
}

/** Loại tệp theo nội dung: chữ ký PDF, tệp nén có thư mục `word/` hoặc `xl/`, hoặc chữ thuần. */
function detectType(bytes: Uint8Array): KnowledgeFileType | null {
  if (startsWith(bytes, PDF_SIGNATURE)) return 'PDF';
  if (startsWith(bytes, ZIP_SIGNATURE)) {
    // Tên các mục trong tệp nén nằm ở dạng chữ thường, không bị nén — đọc thẳng được
    const text = asLatin1(bytes);
    if (text.includes('word/document.xml')) return 'DOCX';
    if (text.includes('xl/workbook.xml')) return 'XLSX';
    return null;
  }
  return looksLikeText(bytes.subarray(0, TEXT_SNIFF_BYTES)) ? 'TXT' : null;
}

/** Kiểm một tệp theo điều kiện tệp tri thức — đọc nội dung tệp để xác định loại thật và số trang. */
export async function inspectKnowledgeFile(file: Blob, fileName: string): Promise<KnowledgeFileInspection> {
  const extension = extensionOf(fileName);
  const declaredType = TYPE_OF_EXTENSION[extension] ?? null;
  const fallbackExtension = extension.replace('.', '') || '?';
  const base: KnowledgeFileInspection = { fileType: declaredType, actualExtension: fallbackExtension, pageCount: null, hasText: true, issue: null };
  if (file.size === 0) return { ...base, issue: 'EMPTY' };
  if (file.size > KNOWLEDGE_MAX_FILE_BYTES) return { ...base, issue: 'SIZE' };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const actualType = detectType(bytes);
  const actualExtension = actualType ? actualType.toLowerCase() : fallbackExtension;
  if (actualType === null || actualType !== declaredType) {
    return { ...base, fileType: actualType, actualExtension, issue: 'TYPE' };
  }
  if (actualType !== 'PDF') return { ...base, actualExtension };

  const text = asLatin1(bytes);
  const pageCount = text.match(PDF_PAGE_PATTERN)?.length ?? 0;
  const hasText = text.includes('/Font');
  const issue = pageCount > KNOWLEDGE_MAX_PDF_PAGES ? 'PAGES' : null;
  return { fileType: 'PDF', actualExtension, pageCount, hasText, issue };
}
