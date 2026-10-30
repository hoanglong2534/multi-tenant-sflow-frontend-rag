/**
 * Hook dữ liệu của trang hỏi đáp và trang lịch sử hỏi đáp. Tin nhắn tải theo từng lô 50 tin, lô đầu là các tin gần nhất,
 * cuộn lên thì tải lô cũ hơn. Hỏi trợ lý báo lỗi tại chỗ (câu hỏi giữ trong khung hội thoại); mọi thao tác ghi làm mới cả
 * nhóm hỏi đáp.
 */
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';

import { queryClient } from '@/lib/query/queryClient';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { MessageRating } from '@/types/enums';

import type { AskInput, ChatSessionQuery } from '../types/chat';

import { chatApi } from './chatApi';

/** Số tin nhắn mỗi lô. */
const MESSAGE_BATCH_SIZE = 50;
const CHAT_KEYS = [queryKeys.chat.all];

/** Làm mới mọi dữ liệu hỏi đáp (danh sách phiên, tin nhắn, hạn mức). */
export function refreshChat(): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: queryKeys.chat.all });
}

/**
 * Một trang phiên của chính mình kèm hạn mức lượt hỏi.
 * @param enabled `false` = không nạp (trang lịch sử trên điện thoại dùng danh sách cuộn để tải thêm thay cho bảng).
 */
export function useChatSessions(query: ChatSessionQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.chat.sessions(query),
    queryFn: () => chatApi.listSessions(query),
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Phiên hỏi đáp theo từng lô nối tiếp — danh sách "cuộn để tải thêm" của trang lịch sử trên điện thoại. */
export function useChatSessionFeed(query: Omit<ChatSessionQuery, 'page'>) {
  return useInfiniteQuery({
    queryKey: queryKeys.chat.sessionFeed(query),
    queryFn: ({ pageParam }) => chatApi.listSessions({ ...query, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.meta.page + 1 < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined),
    meta: { errorMode: 'inline' },
  });
}

/**
 * Tin nhắn của một phiên theo từng lô; lô đầu là các tin gần nhất.
 * @param sessionId `null` khi đang ở phiên mới chưa tạo — không nạp.
 */
export function useChatMessages(sessionId: number | null) {
  return useInfiniteQuery({
    queryKey: queryKeys.chat.messages(sessionId ?? 0),
    queryFn: ({ pageParam }) => chatApi.listMessages(sessionId ?? 0, { page: pageParam, size: MESSAGE_BATCH_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.meta.page + 1 < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined),
    enabled: sessionId !== null,
    meta: { errorMode: 'inline' },
  });
}

/** Mở phiên mới. */
export function useCreateSession() {
  return useAppMutation({
    mutationFn: () => chatApi.createSession(),
    invalidate: CHAT_KEYS,
  });
}

/**
 * Hỏi trợ lý. Lỗi trả về để hiện tại chỗ câu trả lời. Dù thành công hay lỗi đều làm mới phiên — máy chủ đã giữ câu hỏi
 * ngay cả khi dịch vụ trả lời lỗi; câu trả lời về muộn (sau khi người hỏi dừng chờ) cũng hiện ra.
 */
export function useAskQuestion() {
  return useMutation({
    mutationFn: ({ sessionId, input }: { sessionId: number; input: AskInput }) => chatApi.ask(sessionId, input),
    meta: { errorMode: 'inline' },
    onSettled: () => refreshChat(),
  });
}

/** Đánh giá câu trả lời; bỏ đánh giá thì không báo. */
export function useRateMessage() {
  return useAppMutation({
    mutationFn: ({ messageId, rating }: { messageId: number; rating: MessageRating | null }) => chatApi.rateMessage(messageId, rating),
    successCode: (message) => (message.rating ? 'MSG-133' : null),
    invalidate: CHAT_KEYS,
  });
}

/** Đổi tiêu đề phiên; lỗi trả về để hiện tại ô nhập. */
export function useRenameSession() {
  return useAppMutation({
    mutationFn: ({ id, title }: { id: number; title: string }) => chatApi.renameSession(id, title),
    successCode: 'MSG-01',
    invalidate: CHAT_KEYS,
    errorMode: 'inline',
  });
}

/** Xoá phiên cùng mọi tin nhắn — trang tự báo câu "Đã xoá …" kèm tên phiên. */
export function useDeleteSession() {
  return useAppMutation({
    mutationFn: (id: number) => chatApi.deleteSession(id),
    invalidate: CHAT_KEYS,
  });
}
