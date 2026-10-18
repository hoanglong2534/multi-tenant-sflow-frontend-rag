/**
 * Bộ điều hợp MOCK của hỏi đáp với trợ lý ảo — cùng hành vi máy chủ thật: chỉ chạy khi gói bật trợ lý ảo và người gọi có
 * quyền hỏi; mỗi người chỉ thấy, đổi tên, xoá phiên của chính mình; câu hỏi 3–2.000 ký tự; câu chào trả ngay, không tính
 * lượt; hết lượt tháng (khi dùng khoá nền tảng) hoặc nền tảng hết lượt chung trong ngày thì chặn; dịch vụ lỗi thì câu hỏi
 * vẫn được giữ và không trừ lượt. Câu trả lời dựng ở engine/assistantAnswer.ts sau một khoảng chờ giả lập lượt gọi mô hình.
 */
import type { ChatApi } from '@/features/assistant/api/chatApi';
import type { ChatMessage, ChatQuota, ChatSessionRow } from '@/features/assistant/types/chat';
import type { EndpointCode } from '@/lib/api/envelope';
import { MESSAGE_RATINGS, type MessageRating } from '@/types/enums';

import { currentAiFault } from './aiFaults';
import { saveDb } from './db';
import { answerQuestion, isGreeting, type AnswerDraft } from './engine/assistantAnswer';
import { processingDocumentCount } from './engine/knowledgeAccess';
import { advanceKnowledge } from './engine/knowledgeIndexing';
import { currentUsageRow } from './engine/ticketQuota';
import { requireModule, requirePermission } from './guard';
import type { MockChatMessage, MockChatSession, MockTenant, MockUser, TenantDb } from './model';
import { currentMonth, delay, fail, firstDayOfNextMonth, startOfTomorrow } from './mockServer';
import { matchesQuery, paginate, toUtcDayRange } from './query';
import { packageOf, tenantSession } from './tenantContext';
import { displayDateTime } from './ticketView';

/** Độ dài câu hỏi, ký tự. */
const QUESTION_MIN = 3;
const QUESTION_MAX = 2_000;
/** Độ dài tiêu đề phiên, ký tự. */
const TITLE_MAX = 255;
/** Tiêu đề sinh tự động lấy bấy nhiêu ký tự đầu của câu hỏi đầu tiên. */
const AUTO_TITLE_LENGTH = 60;
/** Cỡ trang mặc định của tin nhắn. */
const MESSAGE_PAGE_SIZE = 50;
/** Khoảng chờ giả lập một lượt gọi mô hình, mili giây: bình thường, khi dịch vụ chậm, khi dịch vụ không phản hồi. */
const MODEL_MIN_MS = 1_200;
const MODEL_SPREAD_MS = 1_300;
const MODEL_SLOW_MS = 8_000;
const MODEL_DOWN_MS = 1_000;

/** Kiểm phiên, mô-đun trợ lý ảo, quyền hỏi; đưa việc đánh chỉ mục chạy nền tới hiện tại (để đếm tài liệu đang xử lý đúng). */
function session(endpoint: EndpointCode) {
  const context = tenantSession(endpoint);
  requireModule(endpoint, context.tenant, 'ai');
  requirePermission(endpoint, context.db, context.user, 'KNOWLEDGE_QUERY');
  if (advanceKnowledge(context.db, context.tenant)) saveDb();
  return context;
}

/** Chờ một khoảng. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Phiên của chính người gọi; của người khác hoặc không có → 404 như nhau. */
function findOwnSession(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): MockChatSession {
  const found = db.chatSessions.find((candidate) => candidate.id === id && candidate.userId === user.id);
  if (!found) fail(endpoint, 404, 'MSG-32');
  return found;
}

/** Tin nhắn của một phiên, theo thứ tự ghi. */
function messagesOf(db: TenantDb, sessionId: number): MockChatMessage[] {
  return db.chatMessages.filter((message) => message.sessionId === sessionId);
}

/** Một dòng danh sách phiên kèm câu hỏi đầu, số câu hỏi, số câu trả lời bị chê. */
function toRow(db: TenantDb, chat: MockChatSession): ChatSessionRow {
  const messages = messagesOf(db, chat.id);
  const questions = messages.filter((message) => message.senderType === 'USER');
  return {
    id: chat.id,
    title: chat.title,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    firstQuestion: questions[0]?.content ?? null,
    questionCount: questions.length,
    notHelpfulCount: messages.filter((message) => message.rating === 'NOT_HELPFUL').length,
  };
}

/** Tin nhắn trả cho trang. */
function toMessage(message: MockChatMessage): ChatMessage {
  return {
    id: message.id,
    senderType: message.senderType,
    content: message.content,
    sources: message.sources,
    functionCalled: message.functionCalled,
    rating: message.rating,
    answerKind: message.answerKind,
    messageCode: message.messageCode,
    ticketRefs: message.ticketRefs,
    replyToMessageId: message.replyToMessageId,
    createdAt: message.createdAt,
  };
}

/** `true` khi doanh nghiệp đang dùng khoá của nền tảng — lượt hỏi tính vào hạn mức gói. */
function usesPlatformKey(db: TenantDb): boolean {
  return db.settings.llmApiKey === null;
}

/** Hạn mức lượt hỏi và tình trạng kho hiện ở đầu trang hỏi đáp. */
function quotaOf(db: TenantDb, tenant: MockTenant): ChatQuota {
  const pkg = packageOf(tenant);
  const dailyLimitReached = currentAiFault() === 'DAILY_CAP' && usesPlatformKey(db);
  return {
    keyMode: usesPlatformKey(db) ? 'PLATFORM_KEY' : 'TENANT_KEY',
    packageName: pkg.packageName,
    used: currentUsageRow(tenant).aiCallCount,
    limit: pkg.maxAiCallsPerMonth,
    resetDate: firstDayOfNextMonth(currentMonth()),
    dailyLimitReached,
    dailyResetAt: dailyLimitReached ? startOfTomorrow() : null,
    processingDocuments: processingDocumentCount(db),
    usableDocuments: db.knowledgeDocuments.filter((document) => document.status === 'INDEXED').length,
  };
}

/** `true` khi phiên có tiêu đề, câu hỏi hoặc câu trả lời chứa từ khoá. */
function sessionMatches(db: TenantDb, chat: MockChatSession, q: string | undefined): boolean {
  if (matchesQuery(q, chat.title)) return true;
  return messagesOf(db, chat.id).some((message) => matchesQuery(q, message.content));
}

/** Tiêu đề sinh từ câu hỏi đầu tiên: dòng đầu, cắt gọn. */
function titleFrom(question: string): string {
  const firstLine = question.split('\n')[0]?.trim() ?? question;
  return firstLine.length > AUTO_TITLE_LENGTH ? `${firstLine.slice(0, AUTO_TITLE_LENGTH).trimEnd()}…` : firstLine;
}

/** Ghi một tin nhắn vào phiên và đẩy mốc cập nhật của phiên. */
function pushMessage(db: TenantDb, chat: MockChatSession, fields: Omit<MockChatMessage, 'id' | 'sessionId' | 'createdAt' | 'updatedAt'>): MockChatMessage {
  db.seq.chatMessage += 1;
  const now = new Date().toISOString();
  const message: MockChatMessage = { id: db.seq.chatMessage, sessionId: chat.id, ...fields, createdAt: now, updatedAt: now };
  db.chatMessages.push(message);
  chat.updatedAt = now;
  return message;
}

/** Ghi câu hỏi; câu hỏi đầu tiên đặt tiêu đề phiên. */
function pushQuestion(db: TenantDb, chat: MockChatSession, question: string): MockChatMessage {
  chat.title ??= titleFrom(question);
  return pushMessage(db, chat, {
    senderType: 'USER',
    content: question,
    sources: [],
    functionCalled: null,
    rating: null,
    answerKind: null,
    messageCode: null,
    ticketRefs: [],
    replyToMessageId: null,
  });
}

/** Ghi câu trả lời cho một câu hỏi. */
function pushAnswer(db: TenantDb, chat: MockChatSession, questionId: number, draft: AnswerDraft): MockChatMessage {
  return pushMessage(db, chat, {
    senderType: 'ASSISTANT',
    content: draft.content,
    sources: draft.sources,
    functionCalled: draft.functionCalled,
    rating: null,
    answerKind: draft.answerKind,
    messageCode: draft.messageCode,
    ticketRefs: draft.ticketRefs,
    replyToMessageId: questionId,
  });
}

/** Câu hỏi đã làm sạch; sai độ dài → 400 kèm số ký tự hiện có. */
function cleanQuestion(raw: string): string {
  const question = raw.trim();
  if (question.length < QUESTION_MIN || question.length > QUESTION_MAX) {
    fail('EP-11-18', 400, 'MSG-137', { params: { n: question.length }, fields: [{ key: 'question', message: '' }] });
  }
  return question;
}

/**
 * Bỏ câu hỏi chưa có câu trả lời mà người dùng bấm Gửi lại — câu hỏi được ghi lại ở cuối phiên, không thành hai câu trùng.
 * Câu hỏi đã có câu trả lời hoặc không có thì bỏ qua.
 */
function dropStrandedQuestion(db: TenantDb, sessionId: number, messageId: number | undefined): void {
  if (messageId === undefined) return;
  const answered = db.chatMessages.some((message) => message.replyToMessageId === messageId);
  if (answered) return;
  db.chatMessages = db.chatMessages.filter((message) => !(message.id === messageId && message.sessionId === sessionId && message.senderType === 'USER'));
}

/** Chặn khi nền tảng hết lượt chung trong ngày, hoặc doanh nghiệp hết lượt tháng — chỉ khi dùng khoá nền tảng. */
function assertCallsLeft(db: TenantDb, tenant: MockTenant): void {
  if (!usesPlatformKey(db)) return;
  const quota = quotaOf(db, tenant);
  if (quota.dailyLimitReached) {
    fail('EP-11-18', 429, 'MSG-122', { params: { gioDatLai: displayDateTime(quota.dailyResetAt ?? startOfTomorrow()) } });
  }
  if (quota.limit !== null && quota.used >= quota.limit) {
    fail('EP-11-18', 429, 'MSG-44', { params: { tenGoi: quota.packageName, hanMuc: quota.limit } });
  }
}

/** Thời gian chờ giả lập một lượt gọi mô hình. */
function modelLatencyMs(): number {
  if (currentAiFault() === 'SLOW') return MODEL_SLOW_MS;
  return MODEL_MIN_MS + Math.round(Math.random() * MODEL_SPREAD_MS);
}

/** Bộ điều hợp mock của cổng hỏi đáp. */
export const chatMockApi: ChatApi = {
  async listSessions({ from, to, ...query }) {
    await delay();
    const { db, tenant, user } = session('EP-11-14');
    const range = from && to ? toUtcDayRange('EP-11-14', from, to) : null;
    const sessions = db.chatSessions.filter((chat) => {
      if (chat.userId !== user.id) return false;
      if (range && (chat.updatedAt < range[0] || chat.updatedAt >= range[1])) return false;
      return sessionMatches(db, chat, query.q);
    });
    const page = paginate('EP-11-14', sessions, query, { updatedAt: (chat) => chat.updatedAt }, 'updatedAt,desc');
    return { items: page.items.map((chat) => toRow(db, chat)), meta: page.meta, quota: quotaOf(db, tenant) };
  },

  async createSession() {
    await delay();
    const { db, user } = session('EP-11-15');
    db.seq.chatSession += 1;
    const now = new Date().toISOString();
    const chat: MockChatSession = { id: db.seq.chatSession, userId: user.id, title: null, createdAt: now, updatedAt: now };
    db.chatSessions.push(chat);
    saveDb();
    return toRow(db, chat);
  },

  async renameSession(id, rawTitle) {
    await delay();
    const { db, user } = session('EP-11-24');
    const chat = findOwnSession('EP-11-24', db, user, id);
    const title = rawTitle.trim();
    if (title.length < 1 || title.length > TITLE_MAX) fail('EP-11-24', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'title', message: '' }] });
    chat.title = title;
    chat.updatedAt = new Date().toISOString();
    saveDb();
    return toRow(db, chat);
  },

  async deleteSession(id) {
    await delay();
    const { db, user } = session('EP-11-16');
    findOwnSession('EP-11-16', db, user, id);
    db.chatSessions = db.chatSessions.filter((chat) => chat.id !== id);
    db.chatMessages = db.chatMessages.filter((message) => message.sessionId !== id);
    saveDb();
  },

  async listMessages(sessionId, query) {
    await delay();
    const { db, user } = session('EP-11-17');
    findOwnSession('EP-11-17', db, user, sessionId);
    // Khoá tin nhắn tăng theo thời điểm ghi — sắp theo khoá để hai tin cùng mili giây vẫn đúng thứ tự
    const page = paginate('EP-11-17', messagesOf(db, sessionId), { ...query, size: query.size ?? MESSAGE_PAGE_SIZE }, { createdAt: (message) => message.id }, 'createdAt,asc');
    return { items: page.items.map(toMessage), meta: page.meta };
  },

  async ask(sessionId, input) {
    await delay();
    const checked = session('EP-11-18');
    let chat = findOwnSession('EP-11-18', checked.db, checked.user, sessionId);
    const question = cleanQuestion(input.question);

    // Câu chào trả câu mẫu ngay, không gọi mô hình, không tính lượt
    if (isGreeting(question)) {
      dropStrandedQuestion(checked.db, chat.id, input.retryOfMessageId);
      const asked = pushQuestion(checked.db, chat, question);
      const answer = pushAnswer(checked.db, chat, asked.id, answerQuestion(checked.db, checked.user, question));
      saveDb();
      return { question: toMessage(asked), answer: toMessage(answer) };
    }

    assertCallsLeft(checked.db, checked.tenant);
    dropStrandedQuestion(checked.db, chat.id, input.retryOfMessageId);
    const asked = pushQuestion(checked.db, chat, question);
    saveDb();

    if (currentAiFault() === 'DOWN') {
      await wait(MODEL_DOWN_MS);
      // Câu hỏi đã được giữ trong phiên để hỏi lại; lượt không bị trừ
      fail('EP-11-18', 503, 'MSG-57');
    }
    await wait(modelLatencyMs());

    // Đọc lại phiên sau khoảng chờ để ghi vào bản dữ liệu mới nhất (người dùng có thể vừa xoá phiên ở tab khác)
    const { db, tenant, user } = session('EP-11-18');
    chat = findOwnSession('EP-11-18', db, user, sessionId);
    const draft = answerQuestion(db, user, question);
    const answer = pushAnswer(db, chat, asked.id, draft);
    if (draft.countsCall && usesPlatformKey(db)) {
      const usage = currentUsageRow(tenant);
      usage.aiCallCount += 1;
      usage.updatedAt = new Date().toISOString();
    }
    saveDb();
    return { question: toMessage(asked), answer: toMessage(answer) };
  },

  async rateMessage(messageId, rating) {
    await delay();
    const { db, user } = session('EP-11-19');
    const message = db.chatMessages.find((candidate) => candidate.id === messageId);
    const owned = message !== undefined && db.chatSessions.some((chat) => chat.id === message.sessionId && chat.userId === user.id);
    if (!message || !owned || message.senderType !== 'ASSISTANT') fail('EP-11-19', 404, 'MSG-32');
    const isValid = rating === null || (MESSAGE_RATINGS as readonly string[]).includes(rating);
    if (!isValid || message.answerKind === 'GREETING') fail('EP-11-19', 400, 'MSG-58', { params: { n: 1 } });
    message.rating = rating as MessageRating | null;
    message.updatedAt = new Date().toISOString();
    saveDb();
    return toMessage(message);
  },
};
