/** Bộ điều hợp HTTP của hỏi đáp với trợ lý ảo — gọi máy chủ thật. */
import type { PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { AskResult, ChatMessage, ChatQuota, ChatSessionRow } from '../types/chat';

import type { ChatApi } from './chatApi';

/** Đường dẫn một phiên. */
const sessionPath = (id: number, rest = '') => apiPaths.tenant(`/ai/sessions/${id}${rest}`);
/** Cách sắp tin nhắn: mới nhất trước, để trang đầu là các tin gần nhất. */
const NEWEST_FIRST = ['createdAt,desc'];
/**
 * Chờ câu trả lời của trợ lý tối đa 90 giây (các lời gọi khác 30 giây). Khi dịch vụ mô hình chậm, máy chủ tự dừng lượt
 * hỏi ở giây thứ 80 — trang luôn nhận được câu trả lời hoặc câu báo lỗi kèm nút Gửi lại, không báo lỗi hệ thống trong
 * khi câu trả lời vẫn đang về. Người hỏi vẫn bấm Dừng chờ được bất cứ lúc nào.
 */
const ASK_TIMEOUT_MS = 90_000;

/** Bộ điều hợp HTTP của cổng hỏi đáp. */
export const chatHttpApi: ChatApi = {
  listSessions: async ({ from, to, ...page }) => {
    const result = await http.getPage<ChatSessionRow>('EP-11-14', apiPaths.tenant('/ai/sessions'), { params: toPageParams(page, { from, to }) });
    // Hạn mức lượt hỏi đi kèm trong `meta` — phần bổ sung giao diện cần máy chủ trả thêm
    const meta = result.meta as PageMeta & { quota?: ChatQuota | null };
    return { ...result, quota: meta.quota ?? undefined };
  },
  createSession: () => http.post<ChatSessionRow>('EP-11-15', apiPaths.tenant('/ai/sessions')),
  // Đổi tên phiên — mã điểm cuối là mã tạm do giao diện tự đặt
  renameSession: (id, title) => http.put<ChatSessionRow>('EP-11-24', sessionPath(id), { title }),
  deleteSession: (id) => http.delete<void>('EP-11-16', sessionPath(id)),
  listMessages: (sessionId, page) =>
    http.getPage<ChatMessage>('EP-11-17', sessionPath(sessionId, '/messages'), { params: toPageParams({ ...page, sort: NEWEST_FIRST }) }),
  ask: (sessionId, input) => http.post<AskResult>('EP-11-18', sessionPath(sessionId, '/messages'), input, { timeout: ASK_TIMEOUT_MS }),
  rateMessage: (messageId, rating) => http.put<ChatMessage>('EP-11-19', apiPaths.tenant(`/ai/messages/${messageId}/rating`), { rating }),
};
