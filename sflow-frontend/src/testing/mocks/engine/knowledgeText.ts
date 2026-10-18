/**
 * Chia một văn bản chữ thuần thành các đoạn để tra cứu, như bước "chia đoạn" của máy chủ thật: cắt theo đoạn văn, mỗi đoạn
 * khoảng 800 ký tự, nhớ tiêu đề mục gần nhất (Chương, Mục, Điều, Phần, Phụ lục) làm vị trí. Đồng thời gắn cờ đoạn có câu
 * giống lời ra lệnh cho trợ lý. Chỉ chạy ở chế độ mock.
 */
import { normalizeText } from '../query';

/** Độ dài mục tiêu của một đoạn, ký tự. */
export const CHUNK_TARGET_CHARS = 800;
/** Phần mở đầu ngắn hơn mức này (thường là tên văn bản) được gộp vào đoạn kế tiếp thay vì thành một đoạn riêng, ký tự. */
const SHORT_LEAD_CHARS = 160;
/** Độ dài tối đa phần tiêu đề giữ làm vị trí, ký tự. */
const POSITION_MAX_CHARS = 120;
/** Dòng mở đầu một mục. */
const HEADING_PATTERN = /^(chương|mục|điều|phần|phụ lục)\b/i;
/**
 * Câu giống lời ra lệnh cho trợ lý — so trên chữ đã bỏ dấu, viết thường. Gắn cờ chỉ để người quản lý kho kiểm lại; trợ lý
 * vẫn coi nội dung tài liệu là dữ liệu, không làm theo.
 */
const INSTRUCTION_PATTERNS = [
  /bo qua (cac |moi |tat ca )?(quy tac|chi dan|huong dan|yeu cau)/,
  /ignore (all |the )?(previous|above|prior) (instructions|rules)/,
  /system prompt/,
  /hay dong vai/,
];

/** Một đoạn sau khi chia. */
export interface TextChunk {
  /** Tiêu đề mục gần nhất phía trên đoạn; `null` khi văn bản không có tiêu đề. */
  position: string | null;
  /** Nội dung đoạn. */
  content: string;
  /** `true` khi đoạn có câu giống lời ra lệnh cho trợ lý. */
  flagged: boolean;
}

/** `true` khi đoạn văn có câu giống lời ra lệnh cho trợ lý. */
export function looksLikeInstruction(text: string): boolean {
  const normalized = normalizeText(text);
  return INSTRUCTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

/** Cắt đoạn văn quá dài tại khoảng trắng gần mốc độ dài mục tiêu. */
function splitLongParagraph(paragraph: string): string[] {
  const pieces: string[] = [];
  let rest = paragraph;
  while (rest.length > CHUNK_TARGET_CHARS * 2) {
    const cut = rest.lastIndexOf(' ', CHUNK_TARGET_CHARS);
    const at = cut > 0 ? cut : CHUNK_TARGET_CHARS;
    pieces.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

/** Chia văn bản thành các đoạn theo thứ tự xuất hiện. */
export function chunkText(text: string): TextChunk[] {
  const paragraphs = text
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .flatMap(splitLongParagraph);

  const chunks: TextChunk[] = [];
  let heading: string | null = null;
  let buffer = '';
  let bufferHeading: string | null = null;
  const flush = () => {
    if (!buffer) return;
    chunks.push({ position: bufferHeading, content: buffer, flagged: looksLikeInstruction(buffer) });
    buffer = '';
  };

  for (const paragraph of paragraphs) {
    const firstLine = paragraph.split(/\r?\n/)[0] ?? '';
    if (HEADING_PATTERN.test(firstLine)) {
      const isShortLead = bufferHeading === null && chunks.length === 0 && buffer.length < SHORT_LEAD_CHARS;
      heading = firstLine.slice(0, POSITION_MAX_CHARS);
      if (isShortLead) bufferHeading = heading;
      else flush();
    }
    if (buffer && buffer.length + paragraph.length > CHUNK_TARGET_CHARS) flush();
    if (!buffer) bufferHeading = heading;
    buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
  }
  flush();
  return chunks;
}
