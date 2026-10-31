/** Bộ điều hợp HTTP của hỏi đáp với trợ lý ảo — gọi máy chủ thật. */
import type { PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { AskResult, ChatMessage, ChatQuota, ChatSessionRow } from '../types/chat';

import type { ChatApi } from './chatApi';

/** Đường dẫn một phiên. */
const sessionPath = (id: number, rest = '') => apiPaths.tenant(`/assistant/sessions/${id}${rest}`);
/** Cách sắp tin nhắn: mới nhất trước, để trang đầu là các tin gần nhất. */
const NEWEST_FIRST = ['createdAt,desc'];

/** Bộ điều hợp HTTP của cổng hỏi đáp. */
export const chatHttpApi: ChatApi = {
  listSessions: async ({ from, to, ...page }) => {
    const result = await http.getPage<ChatSessionRow>('EP-11-14', apiPaths.tenant('/assistant/sessions'), {
      params: toPageParams(page, { from, to }),
    });
    // Hạn mức lượt hỏi đi trong `meta` — tài liệu API chưa có, giao diện tự thêm, đang chờ duyệt (EP-11-14)
    const meta = result.meta as PageMeta & { quota: ChatQuota };
    return { ...result, quota: meta.quota };
  },
  createSession: () => http.post<ChatSessionRow>('EP-11-15', apiPaths.tenant('/assistant/sessions')),
  // Đổi tên phiên chưa có điểm cuối trong tài liệu API — giao diện tự đặt mã tạm, đang chờ duyệt (EP-11-24)
  renameSession: (id, title) => http.put<ChatSessionRow>('EP-11-24', sessionPath(id), { title }),
  deleteSession: (id) => http.delete<void>('EP-11-16', sessionPath(id)),
  listMessages: (sessionId, page) =>
    http.getPage<ChatMessage>('EP-11-17', sessionPath(sessionId, '/messages'), {
      params: toPageParams({ ...page, sort: NEWEST_FIRST }),
    }),
  ask: (sessionId, input) => http.post<AskResult>('EP-11-18', sessionPath(sessionId, '/messages'), input),
  rateMessage: (messageId, rating) =>
    http.put<ChatMessage>('EP-11-19', apiPaths.tenant(`/assistant/messages/${messageId}/rating`), { rating }),
};
