/**
 * Seed phiên hỏi đáp mẫu của Hoàng Long, sinh bằng chính bộ trả lời giả lập để nội dung, nguồn trích dẫn khớp kho tri thức
 * mẫu: `nhanvien` có bốn phiên (câu trả lời có nguồn, lời từ chối bị đánh giá không hữu ích, tra cứu đơn, một câu hỏi chưa
 * có câu trả lời), `quanly` có một phiên hỏi tài liệu chỉ vai trò Quản lý được đọc. Phải chạy sau kho tri thức và đơn mẫu.
 */
import { answerQuestion } from '../engine/assistantAnswer';
import type { MockChatSession, MockUser, TenantDb } from '../model';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Một câu hỏi mẫu; `answered: false` = câu hỏi bị bỏ dở, chưa có câu trả lời. */
interface QuestionSeed {
  /** Nội dung câu hỏi. */
  question: string;
  /** Đã có câu trả lời; mặc định có. */
  answered?: boolean;
  /** Người hỏi đã chê câu trả lời là không hữu ích. */
  notHelpful?: boolean;
}

/** Một phiên mẫu. */
interface SessionSeed {
  /** Tên đăng nhập người hỏi. */
  username: string;
  /** Tên phiên. */
  title: string;
  /** Mở phiên cách đây bao lâu, mili giây. */
  agoMs: number;
  /** Các câu hỏi theo thứ tự hỏi. */
  questions: QuestionSeed[];
}

const SESSIONS: SessionSeed[] = [
  {
    username: 'nhanvien',
    title: 'An toàn khi hàn',
    agoMs: 5 * DAY_MS,
    questions: [{ question: 'Thiết bị hàn phải kiểm tra gì trước mỗi ca?', answered: false }],
  },
  {
    username: 'nhanvien',
    title: 'Nghỉ phép năm',
    agoMs: 3 * DAY_MS,
    questions: [{ question: 'Nghỉ phép năm được bao nhiêu ngày?' }, { question: 'Nghỉ kết hôn được mấy ngày?' }],
  },
  {
    username: 'nhanvien',
    title: 'Thủ tục công tác',
    agoMs: DAY_MS,
    questions: [{ question: 'Phụ cấp lưu trú khi đi công tác là bao nhiêu?', notHelpful: true }],
  },
  {
    username: 'nhanvien',
    title: 'Đơn đang chờ duyệt',
    agoMs: 2 * HOUR_MS,
    questions: [{ question: 'Đơn của tôi đến đâu rồi?' }],
  },
  {
    username: 'quanly',
    title: 'Thưởng tháng 13',
    agoMs: 2 * DAY_MS,
    questions: [{ question: 'Thưởng tháng 13 được bao nhiêu?' }],
  },
];

/** Ghi một câu hỏi và (nếu có) câu trả lời của nó vào phiên; trả mốc thời gian sau tin cuối. */
function addExchange(db: TenantDb, chat: MockChatSession, user: MockUser, seed: QuestionSeed, atMs: number): number {
  const askedAt = new Date(atMs).toISOString();
  db.seq.chatMessage += 1;
  const questionId = db.seq.chatMessage;
  db.chatMessages.push({
    id: questionId,
    sessionId: chat.id,
    senderType: 'USER',
    content: seed.question,
    sources: [],
    functionCalled: null,
    rating: null,
    answerKind: null,
    messageCode: null,
    ticketRefs: [],
    replyToMessageId: null,
    createdAt: askedAt,
    updatedAt: askedAt,
  });
  chat.updatedAt = askedAt;
  if (seed.answered === false) return atMs + MINUTE_MS;

  const draft = answerQuestion(db, user, seed.question);
  const answeredAt = new Date(atMs + MINUTE_MS / 6).toISOString();
  db.seq.chatMessage += 1;
  db.chatMessages.push({
    id: db.seq.chatMessage,
    sessionId: chat.id,
    senderType: 'ASSISTANT',
    content: draft.content,
    sources: draft.sources,
    functionCalled: draft.functionCalled,
    rating: seed.notHelpful ? 'NOT_HELPFUL' : null,
    answerKind: draft.answerKind,
    messageCode: draft.messageCode,
    ticketRefs: draft.ticketRefs,
    replyToMessageId: questionId,
    createdAt: answeredAt,
    updatedAt: answeredAt,
  });
  chat.updatedAt = answeredAt;
  return atMs + 2 * MINUTE_MS;
}

/** Dựng phiên hỏi đáp mẫu cho Hoàng Long. */
export function seedChats(tenantDbs: Record<string, TenantDb>, now = Date.now()): void {
  const db = tenantDbs.hoanglong;
  if (!db) return;
  for (const seed of SESSIONS) {
    const user = db.users.find((candidate) => candidate.username === seed.username);
    if (!user) throw new Error(`Seed hỏi đáp hỏng: Hoàng Long không có người dùng ${seed.username}`);
    const openedAt = new Date(now - seed.agoMs).toISOString();
    db.seq.chatSession += 1;
    const chat: MockChatSession = { id: db.seq.chatSession, userId: user.id, title: seed.title, createdAt: openedAt, updatedAt: openedAt };
    db.chatSessions.push(chat);
    let atMs = now - seed.agoMs;
    for (const question of seed.questions) atMs = addExchange(db, chat, user, question, atMs);
  }
}
