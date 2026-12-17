/**
 * Hàm thuần định dạng nguồn trích dẫn: dòng vị trí (mục, trang), chọn câu cần tô theo ý được trích và tách đoạn trích để
 * tô sáng phần được dùng.
 */
import type { TFunction } from 'i18next';

import { normalizeText } from '@/utils/text/search';

import type { KnowledgeExcerpt } from './sourceTypes';

/**
 * Chỗ tách đoạn trích thành câu: sau dấu kết câu kèm khoảng trắng, hoặc xuống dòng. Chuỗi dấu chấm điền chỗ trống của
 * biểu mẫu (`…..`) không tính là hết câu.
 */
const SENTENCE_BREAK = /(?<=[^.…][.!?;])\s+|\n+/;

/** Một từ hoặc con số (đã bỏ dấu). */
const WORD = /[\p{L}\p{N}]+/gu;

/** Câu trong đoạn trích phải chung ít nhất chừng này từ với ý được trích mới được tô. */
const MIN_SHARED_WORDS = 2;

/** Tập từ (bỏ dấu, chữ thường, bỏ từ một ký tự trừ con số) của một đoạn chữ. */
function wordsOf(text: string): Set<string> {
  const words = normalizeText(text).match(WORD) ?? [];
  return new Set(words.filter((word) => word.length > 1 || /\d/.test(word)));
}

/**
 * Câu của đoạn trích khớp nhất với ý đứng trước dấu `[n]` người dùng vừa bấm — để popup tô đúng chỗ chứa ý đó, không
 * phải câu chung cho cả câu trả lời.
 * @returns câu nguyên văn như trong đoạn trích; `null` khi không câu nào chung đủ từ.
 */
export function pickHighlight(excerpt: string, claim: string): string | null {
  const claimWords = wordsOf(claim);
  if (claimWords.size === 0) return null;
  let best: { sentence: string; shared: number; size: number } | null = null;
  for (const raw of excerpt.split(SENTENCE_BREAK)) {
    const sentence = raw.trim();
    if (!sentence) continue;
    const words = wordsOf(sentence);
    let shared = 0;
    for (const word of words) if (claimWords.has(word)) shared += 1;
    // Hoà số từ chung thì chọn câu ngắn hơn — câu dài chứa nhiều thứ khác, ít đúng trọng tâm hơn
    const better = !best || shared > best.shared || (shared === best.shared && words.size < best.size);
    if (better) best = { sentence, shared, size: words.size };
  }
  return best && best.shared >= MIN_SHARED_WORDS ? best.sentence : null;
}

/** Một phần của đoạn trích: thường hoặc được tô sáng. */
interface ExcerptPart {
  /** Nội dung phần. */
  text: string;
  /** `true` khi là phần được dùng để trả lời. */
  highlighted: boolean;
}

/** Tách đoạn trích thành phần thường và phần tô sáng (lần xuất hiện đầu của câu được dùng). */
export function splitExcerpt(excerpt: string, highlight: string | null): ExcerptPart[] {
  const start = highlight ? excerpt.indexOf(highlight) : -1;
  if (!highlight || start < 0) return [{ text: excerpt, highlighted: false }];
  const end = start + highlight.length;
  const parts = [
    { text: excerpt.slice(0, start), highlighted: false },
    { text: excerpt.slice(start, end), highlighted: true },
    { text: excerpt.slice(end), highlighted: false },
  ];
  return parts.filter((part) => part.text.length > 0);
}

/**
 * Dòng vị trí của đoạn: mục trong tài liệu và trang (nếu có), ví dụ "Chương I › Điều 3 · trang 1".
 * @returns `null` khi đoạn không có cả mục lẫn trang — tệp Word, tệp chữ không đặt tiêu đề (chỉ có bảng hay đoạn văn
 *   thường) và không có số trang; nơi hiện chỉ ghi tên tài liệu, không ghi câu "không xác định" trông như báo lỗi.
 */
export function formatSourceLocation(t: TFunction, source: Pick<KnowledgeExcerpt, 'position' | 'page'>): string | null {
  const page = source.page !== null ? t('common:knowledgeSource.page', { n: source.page }) : null;
  const parts = [source.position, page].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(' · ') : null;
}
