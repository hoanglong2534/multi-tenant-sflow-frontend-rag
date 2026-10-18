/**
 * Tìm đoạn tài liệu liên quan tới một câu hỏi — bản giả lập bước truy xuất của trợ lý: không có véc-tơ, chấm điểm theo số từ
 * khoá chung và cặp từ đi liền nhau (giữ dấu, bỏ từ hư). Chỉ chấm trong các tài liệu được truyền vào — người gọi phải lọc
 * phạm vi đọc trước. Đoạn bị gắn cờ nghi chứa câu ra lệnh không bao giờ được chọn để trả lời.
 */
import type { KnowledgeChunk } from '@/features/assistant/types/knowledge';

import type { MockKnowledgeDocument, TenantDb } from '../model';

import { chunksOfDocument } from './knowledgeChunks';

/** Từ hư, từ hỏi — bỏ khi so khớp. */
const STOPWORDS = new Set([
  'là', 'của', 'và', 'có', 'không', 'được', 'bao', 'nhiêu', 'thế', 'nào', 'gì', 'tôi', 'bạn', 'cho', 'về', 'thì', 'một',
  'những', 'các', 'trong', 'khi', 'để', 'ở', 'tại', 'với', 'hỏi', 'xin', 'cần', 'phải', 'này', 'đó', 'hay', 'nếu', 'vậy',
  'à', 'nhé', 'ạ', 'ơi', 'mình', 'em', 'anh', 'sao', 'như', 'theo', 'từ', 'đến', 'lúc', 'bằng', 'trên', 'dưới', 'ai',
  'đâu', 'rồi', 'chưa', 'sẽ', 'đã', 'đang', 'ra', 'vào', 'lên', 'xuống', 'làm', 'muốn', 'biết', 'mấy', 'thể', 'đơn',
]);
/** Tỷ lệ từ khoá chung tối thiểu để coi một đoạn là liên quan khi không có cặp từ nào trùng. */
const MIN_TOKEN_RATIO = 0.6;
/** Điểm cộng cho mỗi cặp từ đi liền nhau trùng với câu hỏi. */
const BIGRAM_WEIGHT = 0.5;
/** Điểm cộng khi tên tài liệu chứa từ khoá của câu hỏi. */
const DOC_NAME_WEIGHT = 0.3;

/** Một đoạn tìm được kèm điểm và câu khớp nhất trong đoạn. */
export interface ChunkMatch {
  /** Tài liệu chứa đoạn. */
  document: MockKnowledgeDocument;
  /** Đoạn. */
  chunk: KnowledgeChunk;
  /** Điểm liên quan — càng cao càng liên quan. */
  score: number;
  /** Câu trong đoạn khớp câu hỏi nhất — dùng để trả lời và tô sáng. */
  sentence: string;
}

/**
 * Các từ khoá của một đoạn chữ: chữ thường, GIỮ dấu (tiếng Việt bỏ dấu dễ trùng nghĩa: "bỏ" · "bộ" · "bố"), bỏ dấu câu, bỏ
 * từ hư.
 */
export function contentTokens(text: string): string[] {
  return text
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 0 && !STOPWORDS.has(token));
}

/** Các cặp từ khoá đi liền nhau, dạng "a b". */
function bigramsOf(tokens: string[]): string[] {
  const pairs: string[] = [];
  for (let index = 0; index + 1 < tokens.length; index += 1) pairs.push(`${tokens[index]} ${tokens[index + 1]}`);
  return pairs;
}

/** Số từ khoá và số cặp từ của câu hỏi có mặt trong một đoạn chữ. */
function overlapOf(questionTokens: string[], questionBigrams: string[], text: string) {
  // Đệm khoảng trắng hai đầu để so khớp trọn từ: " phep " không khớp trong " phepxyz "
  const haystack = ` ${contentTokens(text).join(' ')} `;
  const tokenHits = questionTokens.filter((token) => haystack.includes(` ${token} `)).length;
  const bigramHits = questionBigrams.filter((pair) => haystack.includes(` ${pair} `)).length;
  return { tokenHits, bigramHits };
}

/** Câu trong đoạn khớp câu hỏi nhất. */
function bestSentence(content: string, questionTokens: string[], questionBigrams: string[]): string {
  // Tách theo dấu kết câu và theo dòng — dòng tiêu đề mục ("Điều 2. Kiểm tra đầu ca") là một câu riêng
  const sentences = content.split(/(?<=[.!?])\s+|\n+/).filter((sentence) => sentence.trim().length > 0);
  let best = sentences[0] ?? content;
  let bestScore = -1;
  for (const sentence of sentences) {
    const { tokenHits, bigramHits } = overlapOf(questionTokens, questionBigrams, sentence);
    const score = tokenHits + 2 * bigramHits;
    if (score > bestScore) {
      best = sentence;
      bestScore = score;
    }
  }
  return best.trim();
}

/**
 * Chấm điểm một đoạn theo câu hỏi.
 * @returns điểm; `null` khi đoạn không đủ liên quan.
 */
function scoreChunk(questionTokens: string[], questionBigrams: string[], content: string, docName: string): number | null {
  const { tokenHits, bigramHits } = overlapOf(questionTokens, questionBigrams, content);
  const ratio = tokenHits / questionTokens.length;
  const isRelevant = bigramHits > 0 || (questionTokens.length >= 2 && ratio >= MIN_TOKEN_RATIO);
  if (!isRelevant) return null;
  const nameHit = overlapOf(questionTokens, questionBigrams, docName).tokenHits > 0 ? DOC_NAME_WEIGHT : 0;
  return ratio + BIGRAM_WEIGHT * bigramHits + nameHit;
}

/**
 * Các đoạn liên quan nhất tới câu hỏi trong các tài liệu cho trước, điểm cao trước.
 * @param documents tài liệu đã lọc phạm vi đọc và trạng thái — hàm này không tự kiểm quyền.
 */
export function searchChunks(db: TenantDb, documents: MockKnowledgeDocument[], question: string): ChunkMatch[] {
  const questionTokens = contentTokens(question);
  if (questionTokens.length === 0) return [];
  const questionBigrams = bigramsOf(questionTokens);
  const matches: ChunkMatch[] = [];
  for (const document of documents) {
    for (const chunk of chunksOfDocument(db, document)) {
      // Nội dung tài liệu là dữ liệu, không phải mệnh lệnh — đoạn nghi chứa câu ra lệnh không được dùng để trả lời
      if (chunk.flagged) continue;
      const score = scoreChunk(questionTokens, questionBigrams, chunk.content, document.docName);
      if (score === null) continue;
      matches.push({ document, chunk, score, sentence: bestSentence(chunk.content, questionTokens, questionBigrams) });
    }
  }
  return matches.sort((a, b) => b.score - a.score || a.document.id - b.document.id || a.chunk.seq - b.chunk.seq);
}
