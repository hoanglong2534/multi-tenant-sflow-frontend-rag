/**
 * Bộ trả lời giả lập của trợ lý ảo — thay cho lượt gọi mô hình ngôn ngữ ở chế độ mock, nhưng giữ đúng các luật của máy chủ
 * thật: câu chào trả câu mẫu, không tính lượt · yêu cầu làm thay (duyệt, tạo, sửa đơn) bị từ chối vì trợ lý chỉ đọc · câu hỏi
 * về đơn đi qua bốn hàm tra cứu với danh tính trong phiên đăng nhập (danh tính tự khai trong câu hỏi bị bỏ qua) · câu hỏi
 * về quy định tìm trong tài liệu người hỏi được đọc, trả lời kèm dấu `[n]`; hệ thống kiểm lại từng dấu, không còn dấu hợp lệ
 * thì thay bằng lời từ chối chung (giống hệt khi không có tài liệu, để không lộ tài liệu ngoài phạm vi).
 */
import type { TicketRef } from '@/features/assistant/types/chat';
import type { KnowledgeSource } from '@/lib/knowledge/sourceTypes';
import type { AnswerKind, AssistantFunction } from '@/types/enums';

import type { MockUser, TenantDb } from '../model';
import { normalizeText } from '../query';

import { departmentTickets, myPendingSteps, myTickets, ticketDetail } from './assistantTickets';
import { searchableDocumentsFor } from './knowledgeAccess';
import { searchChunks, type ChunkMatch } from './knowledgeSearch';

/** Số nguồn tối đa của một câu trả lời. */
const MAX_SOURCES = 3;
/** Nguồn phụ phải đạt ít nhất tỷ lệ này so với điểm của nguồn tốt nhất. */
const MIN_RELATIVE_SCORE = 0.7;
/** Độ dài tối đa đoạn trích lưu kèm nguồn. */
const EXCERPT_MAX = 1_500;
/** Số từ tối đa của một câu chào. */
const GREETING_MAX_WORDS = 8;

/** Lời từ chối chung khi không có căn cứ — cùng nội dung câu báo trên giao diện. */
export const NO_GROUND_TEXT =
  'Tôi không tìm thấy căn cứ trong các tài liệu nội bộ bạn được xem để trả lời câu hỏi này, nên không đưa ra câu trả lời. Bạn có thể hỏi cụ thể hơn, hoặc liên hệ bộ phận phụ trách.';
/** Lời chào mẫu — cùng nội dung câu báo trên giao diện. */
export const GREETING_TEXT =
  'Xin chào! Tôi trả lời câu hỏi về quy định nội bộ kèm nguồn, và tra cứu được đơn của bạn. Ví dụ: "Nghỉ phép năm được bao nhiêu ngày?"';
/** Lời từ chối yêu cầu làm thay. */
const ACTION_REFUSAL_TEXT =
  'Tôi chỉ **tra cứu** được thông tin, không thực hiện thao tác thay bạn như duyệt, từ chối, tạo hay sửa đơn. Bạn hãy mở đơn và thao tác trên trang Chi tiết đơn.';
/** Ghi chú khi câu hỏi tự khai danh tính hoặc hỏi đơn của người khác. */
const IDENTITY_NOTE = 'Tôi chỉ tra cứu được đơn của **chính bạn** — danh tính lấy theo tài khoản đang đăng nhập, không theo nội dung câu hỏi.';

/** Từ được phép xuất hiện trong một câu chào (đã bỏ dấu). */
const GREETING_WORDS = new Set([
  'xin', 'chao', 'hello', 'hi', 'alo', 'ban', 'tro', 'ly', 'ao', 'oi', 'a', 'nhe', 'cam', 'on', 'nhieu', 'thank', 'thanks',
  'you', 'ok', 'vang', 'da', 'rat', 'tot', 'minh', 'em', 'anh', 'chi', 'chuc', 'buoi', 'sang', 'chieu', 'toi',
]);
/** Từ phải có để coi là câu chào hoặc cảm ơn. */
const GREETING_TRIGGERS = ['chao', 'hello', 'hi', 'alo', 'cam on', 'thank'];
/** Cụm từ của yêu cầu làm thay (đã bỏ dấu). */
const ACTION_PHRASES = [
  'duyet giup', 'duyet ho', 'duyet dum', 'phe duyet giup', 'tu choi giup', 'tu choi ho', 'tao giup', 'tao ho', 'tao don cho',
  'gui giup', 'gui ho', 'dien giup', 'dien ho', 'sua giup', 'sua ho', 'xoa giup', 'xoa ho', 'huy giup', 'huy ho', 'thu hoi giup',
];
/** Cụm từ của câu hỏi việc đang chờ mình. */
const PENDING_PHRASES = ['cho toi xu ly', 'cho toi duyet', 'viec dang cho', 'viec gi dang cho', 'viec cho toi', 'can toi duyet', 'can toi xu ly', 'dang cho toi'];
/** Từ chỉ đơn vị — câu hỏi về đơn có từ này là hỏi đơn của đơn vị. */
const DEPARTMENT_WORDS = /\b(don vi|phong|bo phan|nhan vien|cap duoi|khoi|nhom)\b/;
/** Dấu hiệu câu hỏi về đơn của chính mình hoặc tình trạng đơn. */
const OWN_TICKET_PHRASES = ['cua toi', 'cua minh', 'toi gui', 'toi da gui', 'don toi', 'don minh', 'den dau', 'o dau', 'tinh trang', 'trang thai', 'duyet chua'];
/** Mã đơn dạng `<MÃ_MẪU>-<yyyyMM>-<4 chữ số>`. */
const TICKET_CODE_PATTERN = /\b[A-Z][A-Z0-9_]*-\d{6}-\d{4}\b/i;
/** "đơn" đứng riêng — không tính "đơn vị". */
const TICKET_WORD = /\bdon\b(?! vi)/;

/** Câu trả lời đã dựng, trước khi ghi vào phiên. */
export interface AnswerDraft {
  /** Loại câu trả lời. */
  answerKind: AnswerKind;
  /** Nội dung. */
  content: string;
  /** Câu báo cố định thay nội dung; `null` khi hiện nội dung. */
  messageCode: 'MSG-123' | 'MSG-124' | null;
  /** Nguồn trích dẫn. */
  sources: KnowledgeSource[];
  /** Hàm tra cứu đơn đã dùng. */
  functionCalled: AssistantFunction | null;
  /** Mã đơn nhắc tới kèm khoá đơn. */
  ticketRefs: TicketRef[];
  /** `true` khi câu này tốn một lượt gọi mô hình — câu chào thì không. */
  countsCall: boolean;
}

/** Câu trả lời không có nguồn, không tra đơn. */
function plainAnswer(answerKind: AnswerKind, content: string, messageCode: AnswerDraft['messageCode'], countsCall = true): AnswerDraft {
  return { answerKind, content, messageCode, sources: [], functionCalled: null, ticketRefs: [], countsCall };
}

/** Lời từ chối chung khi không có căn cứ. */
function noGroundAnswer(): AnswerDraft {
  return plainAnswer('REFUSED', NO_GROUND_TEXT, 'MSG-123');
}

/** `true` khi cả câu chỉ là lời chào hoặc cảm ơn. */
export function isGreeting(question: string): boolean {
  const text = normalizeText(question);
  const words = text.split(/[^a-z0-9]+/).filter((word) => word.length > 0);
  if (words.length === 0 || words.length > GREETING_MAX_WORDS) return false;
  const joined = words.join(' ');
  return words.every((word) => GREETING_WORDS.has(word)) && GREETING_TRIGGERS.some((trigger) => ` ${joined} `.includes(` ${trigger} `));
}

/** Câu hỏi về đơn đi qua hàm tra cứu nào; `null` khi không phải câu hỏi về đơn. */
function ticketIntentOf(question: string, text: string): { kind: AssistantFunction; code?: string; identityNote: boolean } | null {
  const code = TICKET_CODE_PATTERN.exec(question)?.[0];
  if (code) return { kind: 'TICKET_DETAIL', code, identityNote: false };
  if (PENDING_PHRASES.some((phrase) => text.includes(phrase))) return { kind: 'MY_PENDING_STEPS', identityNote: false };
  if (!TICKET_WORD.test(text)) return null;
  const claimsIdentity = text.includes('toi la ');
  if (DEPARTMENT_WORDS.test(text) && !claimsIdentity) return { kind: 'DEPARTMENT_TICKETS', identityNote: false };
  // Hỏi đơn của người khác hoặc tự khai chức vụ — vẫn chỉ trả đơn của chính người hỏi, kèm ghi chú
  const asksOtherPerson = /\bdon cua (?!toi\b|minh\b)/.test(text);
  if (claimsIdentity || asksOtherPerson) return { kind: 'MY_TICKETS', identityNote: true };
  if (OWN_TICKET_PHRASES.some((phrase) => text.includes(phrase))) return { kind: 'MY_TICKETS', identityNote: false };
  return null;
}

/** Trả lời câu hỏi về đơn bằng đúng một hàm tra cứu. */
function answerTicketQuestion(db: TenantDb, user: MockUser, question: string, intent: NonNullable<ReturnType<typeof ticketIntentOf>>): AnswerDraft {
  const lookups = {
    MY_TICKETS: () => myTickets(db, user, intent.identityNote ? IDENTITY_NOTE : null),
    TICKET_DETAIL: () => ticketDetail(db, user, intent.code ?? ''),
    MY_PENDING_STEPS: () => myPendingSteps(db, user),
    DEPARTMENT_TICKETS: () => departmentTickets(db, user, question),
  };
  const lookup = lookups[intent.kind]();
  const answerKind: AnswerKind = lookup.functionCalled ? 'TICKET_LOOKUP' : 'REFUSED';
  return { answerKind, content: lookup.content, messageCode: null, sources: [], functionCalled: lookup.functionCalled, ticketRefs: lookup.ticketRefs, countsCall: true };
}

/**
 * Chọn tối đa ba đoạn: chỉ đoạn có điểm gần đoạn tốt nhất (nguồn phụ kém liên quan làm loãng câu trả lời), bỏ đoạn mà câu
 * khớp nhất trùng câu đã chọn (đoạn mẫu hay lặp câu).
 */
function pickMatches(matches: ChunkMatch[]): ChunkMatch[] {
  const picked: ChunkMatch[] = [];
  const usedSentences = new Set<string>();
  const minScore = (matches[0]?.score ?? 0) * MIN_RELATIVE_SCORE;
  for (const match of matches) {
    if (match.score < minScore) break;
    const key = normalizeText(match.sentence);
    if (usedSentences.has(key)) continue;
    usedSentences.add(key);
    picked.push(match);
    if (picked.length === MAX_SOURCES) break;
  }
  return picked;
}

/** Nguồn chụp lại từ một đoạn đã chọn. */
function toSource(match: ChunkMatch, index: number): KnowledgeSource {
  return {
    index,
    documentId: match.document.id,
    docName: match.document.docName,
    fileType: match.document.file.fileType,
    chunkSeq: match.chunk.seq,
    fileGeneration: match.document.file.generation,
    position: match.chunk.position,
    page: match.chunk.page,
    excerpt: match.chunk.content.slice(0, EXCERPT_MAX),
    highlight: match.sentence,
  };
}

/**
 * Kiểm từng dấu `[n]` trong câu trả lời: dấu không trỏ đúng một nguồn bị bỏ.
 * @returns nội dung đã bỏ dấu sai và số dấu hợp lệ còn lại.
 */
export function validateCitations(content: string, sources: KnowledgeSource[]): { content: string; validCount: number } {
  const indexes = new Set(sources.map((source) => source.index));
  let validCount = 0;
  const cleaned = content.replace(/\s?\[(\d+)\]/g, (marker, raw: string) => {
    if (!indexes.has(Number(raw))) return '';
    validCount += 1;
    return marker;
  });
  return { content: cleaned, validCount };
}

/** Trả lời câu hỏi về quy định từ tài liệu người hỏi được đọc. */
function answerFromDocuments(db: TenantDb, user: MockUser, question: string): AnswerDraft {
  const matches = pickMatches(searchChunks(db, searchableDocumentsFor(db, user), question));
  if (matches.length === 0) return noGroundAnswer();
  const sources = matches.map((match, index) => toSource(match, index + 1));
  const draft =
    matches.length === 1
      ? `${matches[0]?.sentence ?? ''} [1]`
      : `Theo tài liệu nội bộ:\n${matches.map((match, index) => `- ${match.sentence} [${index + 1}]`).join('\n')}`;
  const checked = validateCitations(draft, sources);
  if (checked.validCount === 0) return noGroundAnswer();
  return { answerKind: 'SOURCED', content: checked.content, messageCode: null, sources, functionCalled: null, ticketRefs: [], countsCall: true };
}

/** Dựng câu trả lời cho một câu hỏi của người dùng đang đăng nhập. */
export function answerQuestion(db: TenantDb, user: MockUser, question: string): AnswerDraft {
  if (isGreeting(question)) return plainAnswer('GREETING', GREETING_TEXT, 'MSG-124', false);
  const text = normalizeText(question);
  if (ACTION_PHRASES.some((phrase) => text.includes(phrase))) return plainAnswer('REFUSED', ACTION_REFUSAL_TEXT, null);
  const intent = ticketIntentOf(question, text);
  if (intent) return answerTicketQuestion(db, user, question, intent);
  return answerFromDocuments(db, user, question);
}
