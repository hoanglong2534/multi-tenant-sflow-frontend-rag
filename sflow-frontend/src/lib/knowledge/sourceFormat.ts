/** Hàm thuần định dạng nguồn trích dẫn: dòng vị trí (mục, trang) và tách đoạn trích để tô sáng phần được dùng. */
import type { TFunction } from 'i18next';

import type { KnowledgeExcerpt } from './sourceTypes';

/** Một phần của đoạn trích: thường hoặc được tô sáng. */
export interface ExcerptPart {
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

/** Dòng vị trí của đoạn: mục trong tài liệu và trang (nếu có), ví dụ "Chương I › Điều 3 · trang 1". */
export function formatSourceLocation(t: TFunction, source: Pick<KnowledgeExcerpt, 'position' | 'page'>): string {
  const page = source.page !== null ? t('common:knowledgeSource.page', { n: source.page }) : null;
  const parts = [source.position, page].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(' · ') : t('common:knowledgeSource.noPosition');
}
