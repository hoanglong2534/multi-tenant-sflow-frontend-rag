/**
 * Ghép tin nhắn của một phiên thành các lượt hỏi đáp (câu hỏi kèm câu trả lời của nó) để hiện đúng thứ tự, kể cả khi câu
 * trả lời về muộn sau câu hỏi kế tiếp. Hàm thuần, không gọi máy chủ.
 */
import type { ChatMessage } from '../types/chat';

/** Một lượt hỏi đáp. */
export interface ChatExchange {
  /** Câu hỏi. */
  question: ChatMessage;
  /** Câu trả lời; `null` khi câu hỏi chưa có câu trả lời (người hỏi dừng chờ, dịch vụ lỗi, mất kết nối). */
  answer: ChatMessage | null;
}

/** Các lượt hỏi đáp theo thứ tự câu hỏi, từ cũ tới mới. */
export function toExchanges(messages: ChatMessage[]): ChatExchange[] {
  const answers = new Map<number, ChatMessage>();
  for (const message of messages) {
    if (message.senderType === 'ASSISTANT' && message.replyToMessageId !== null) answers.set(message.replyToMessageId, message);
  }
  return messages
    .filter((message) => message.senderType === 'USER')
    .sort((a, b) => a.id - b.id)
    .map((question) => ({ question, answer: answers.get(question.id) ?? null }));
}

/** `true` khi câu trả lời được đánh giá: có nguồn, tra cứu đơn hoặc từ chối (lời chào thì không). */
export function canRate(answer: ChatMessage): boolean {
  return answer.answerKind !== null && answer.answerKind !== 'GREETING';
}
