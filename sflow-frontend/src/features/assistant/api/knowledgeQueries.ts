/**
 * Hook dữ liệu của các trang kho tri thức, khoá mô hình ngôn ngữ và mức dùng trợ lý. Bảng tài liệu và trang chi tiết tự
 * hỏi lại máy chủ mỗi 5 giây khi còn tài liệu chờ hoặc đang xử lý, dừng khi không còn. Mọi thao tác ghi làm mới cả nhóm.
 */
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';

import { saveFile } from '@/lib/api/download';
import { queryClient } from '@/lib/query/queryClient';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { KnowledgeChunkQuery, KnowledgeInfoInput, KnowledgeQuery, KnowledgeScopeInput, KnowledgeUploadMeta, UploadProgressHandler } from '../types/knowledge';
import { hasBusyDocument, isBusy } from '../utils/knowledgeStatus';

import { aiConfigApi } from './aiConfigApi';
import { knowledgeApi } from './knowledgeApi';

/** Khoảng tự làm mới khi còn tài liệu đang xử lý, mili giây. */
export const KNOWLEDGE_REFRESH_MS = 5_000;
const KNOWLEDGE_KEYS = [queryKeys.knowledge.all];

/** Một trang bảng tài liệu kèm số liệu đầu trang; tự làm mới khi còn tài liệu đang xử lý. */
export function useKnowledgeList(query: KnowledgeQuery) {
  return useQuery({
    queryKey: queryKeys.knowledge.list(query),
    queryFn: () => knowledgeApi.listDocuments(query),
    placeholderData: keepPreviousData,
    refetchInterval: (state) => (state.state.data && hasBusyDocument(state.state.data.items) ? KNOWLEDGE_REFRESH_MS : false),
    meta: { errorMode: 'inline' },
  });
}

/**
 * Chi tiết một tài liệu; tự làm mới khi tài liệu hoặc bản tệp đang thay còn đang xử lý.
 * @param id `null` khi trang chưa có khoá tài liệu — không nạp.
 */
export function useKnowledgeDocument(id: number | null) {
  return useQuery({
    queryKey: queryKeys.knowledge.detail(id ?? 0),
    queryFn: () => knowledgeApi.getDocument(id ?? 0),
    enabled: id !== null,
    refetchInterval: (state) => (state.state.data && isBusy(state.state.data) ? KNOWLEDGE_REFRESH_MS : false),
    meta: { errorMode: 'inline' },
  });
}

/**
 * Một trang các đoạn của tài liệu.
 * @param revision mốc tài liệu dùng được gần nhất — đổi (vừa đánh chỉ mục xong, vừa thay tệp) thì nạp lại danh sách đoạn.
 */
export function useKnowledgeChunks(id: number, query: KnowledgeChunkQuery, revision: string | null) {
  return useQuery({
    queryKey: queryKeys.knowledge.chunks(id, { ...query, revision }),
    queryFn: () => knowledgeApi.listChunks(id, query),
    enabled: revision !== null,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Làm mới mọi dữ liệu kho tri thức — trang tải lên gọi một lần sau khi xong cả lượt. */
export function refreshKnowledge(): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
}

/**
 * Tải một tệp lên. Không báo thành công từng tệp — trang tự báo một câu cho cả lượt; lỗi trả về để hiện trên dòng tệp.
 * Không làm mới bảng sau mỗi tệp; trang làm mới một lần khi xong cả lượt.
 */
export function useUploadDocument() {
  return useMutation({
    mutationFn: ({ file, meta, onProgress }: { file: File; meta: KnowledgeUploadMeta; onProgress: UploadProgressHandler }) =>
      knowledgeApi.uploadDocument(file, meta, onProgress),
    meta: { errorMode: 'inline' },
  });
}

/** Sửa tên, mô tả và phạm vi trong một lần bấm Lưu; chỉ gọi điểm cuối của phần đã đổi. */
export function useSaveDocument() {
  return useAppMutation({
    mutationFn: async ({ id, info, scope }: { id: number; info: KnowledgeInfoInput | null; scope: KnowledgeScopeInput | null }) => {
      if (info) await knowledgeApi.updateDocument(id, info);
      if (scope) await knowledgeApi.updateScope(id, scope);
    },
    successCode: 'MSG-01',
    invalidate: KNOWLEDGE_KEYS,
    errorMode: 'inline',
  });
}

/** Thay tệp; lỗi trả về để hiện ngay dưới ô chọn tệp. */
export function useReplaceFile() {
  return useAppMutation({
    mutationFn: ({ id, file, onProgress }: { id: number; file: File; onProgress: UploadProgressHandler }) => knowledgeApi.replaceFile(id, file, onProgress),
    invalidate: KNOWLEDGE_KEYS,
    errorMode: 'inline',
  });
}

/** Đưa tài liệu lỗi về hàng đợi. */
export function useReindexDocument() {
  return useAppMutation({
    mutationFn: (id: number) => knowledgeApi.reindexDocument(id),
    invalidate: KNOWLEDGE_KEYS,
  });
}

/** Xoá tài liệu. */
export function useDeleteDocument() {
  return useAppMutation({
    mutationFn: (id: number) => knowledgeApi.deleteDocument(id),
    invalidate: KNOWLEDGE_KEYS,
  });
}

/** Tải tệp gốc của tài liệu về máy. */
export function useDownloadDocument() {
  return useAppMutation({
    mutationFn: ({ id, fileName }: { id: number; fileName: string }) => knowledgeApi.downloadDocument(id, fileName),
    onSuccess: (file) => saveFile(file),
  });
}

/** Nguồn khoá đang dùng kèm bản che. */
export function useAiKeyConfig() {
  return useQuery({
    queryKey: queryKeys.knowledge.aiConfig,
    queryFn: () => aiConfigApi.getConfig(),
    meta: { errorMode: 'inline' },
  });
}

/** Lưu khoá riêng; lỗi định dạng trả về để hiện dưới ô. */
export function useSaveAiKey() {
  return useAppMutation({
    mutationFn: (apiKey: string) => aiConfigApi.saveKey(apiKey),
    successCode: 'MSG-01',
    invalidate: KNOWLEDGE_KEYS,
    errorMode: 'inline',
  });
}

/** Gỡ khoá riêng. */
export function useRemoveAiKey() {
  return useAppMutation({
    mutationFn: () => aiConfigApi.removeKey(),
    successCode: 'MSG-01',
    invalidate: KNOWLEDGE_KEYS,
  });
}

/** Kiểm thử khoá — kết quả hiện cạnh nút, không báo nổi. */
export function useTestAiKey() {
  return useMutation({
    mutationFn: (apiKey: string | null) => aiConfigApi.testKey(apiKey),
    meta: { errorMode: 'inline' },
  });
}

/**
 * Số liệu mức dùng trợ lý của một tháng.
 * @param month dạng `yyyy-MM`; chuỗi rỗng = tháng hiện tại.
 */
export function useAiUsage(month: string) {
  return useQuery({
    queryKey: queryKeys.knowledge.usage(month),
    queryFn: () => aiConfigApi.getUsage(month || undefined),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}
