/**
 * Cổng hỏi đáp với trợ lý ảo: các phiên của chính người đăng nhập (xem, tạo, đổi tên, xoá), tin nhắn của một phiên, hỏi trợ
 * lý và đánh giá câu trả lời. Danh tính người hỏi do máy chủ lấy từ phiên đăng nhập, không gửi kèm câu hỏi.
 */
import type { Page, PageQuery } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { MessageRating } from '@/types/enums';

import type { AskInput, AskResult, ChatMessage, ChatSessionPage, ChatSessionQuery, ChatSessionRow } from '../types/chat';

import { chatHttpApi } from './chatHttpApi';

/** Các thao tác hỏi đáp. */
export interface ChatApi {
  /** Một trang phiên của chính mình, cập nhật gần nhất trước, kèm hạn mức lượt hỏi. */
  listSessions(query: ChatSessionQuery): Promise<ChatSessionPage>;
  /** Mở một phiên trống — tiêu đề sinh từ câu hỏi đầu. */
  createSession(): Promise<ChatSessionRow>;
  /** Đổi tiêu đề phiên, 1–255 ký tự. */
  renameSession(id: number, title: string): Promise<ChatSessionRow>;
  /** Xoá phiên cùng mọi tin nhắn của nó. */
  deleteSession(id: number): Promise<void>;
  /** Một trang tin nhắn của phiên, MỚI NHẤT trước (trang 0 là các tin gần nhất) — trang tự đảo lại để hiện cũ trước. */
  listMessages(sessionId: number, query: PageQuery): Promise<Page<ChatMessage>>;
  /** Hỏi trợ lý; câu trả lời chỉ về khi đã kiểm trích dẫn xong. */
  ask(sessionId: number, input: AskInput): Promise<AskResult>;
  /** Đánh giá câu trả lời; `null` để bỏ đánh giá. */
  rateMessage(messageId: number, rating: MessageRating | null): Promise<ChatMessage>;
}

/** Cổng hỏi đáp — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const chatApi = selectAdapter<ChatApi>(chatHttpApi, () => import('@/testing/mocks/chatMockApi').then((m) => m.chatMockApi));
