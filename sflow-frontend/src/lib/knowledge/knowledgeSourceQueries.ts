/**
 * Hook dữ liệu nguồn tri thức dùng chung: kiểm lại tài liệu nguồn mỗi lần mở popup nguồn, tải tệp gốc, và tài liệu liên quan
 * tới loại đơn. Lỗi đều xử lý tại chỗ — khối tài liệu liên quan lỗi thì ẩn hẳn, không làm phiền việc xử lý đơn.
 */
import { useQuery } from '@tanstack/react-query';

import { useAppMutation } from '@/lib/query/useAppMutation';
import { queryKeys } from '@/lib/query/queryKeys';

import { knowledgeSourceApi } from './knowledgeSourceApi';
import type { RelatedDocumentsTarget } from './sourceTypes';

/**
 * Tình trạng hiện tại của tài liệu nguồn. Luôn hỏi lại máy chủ mỗi lần popup mở (không dùng kết quả cũ), vì quyền đọc và
 * bản tệp có thể vừa đổi.
 * @param source `null` khi popup đóng — không nạp.
 */
export function useSourceAvailability(source: { documentId: number; fileGeneration: number } | null) {
  return useQuery({
    queryKey: queryKeys.knowledgeSource.check(source?.documentId ?? 0, source?.fileGeneration ?? 0),
    queryFn: () => knowledgeSourceApi.checkSource(source?.documentId ?? 0, source?.fileGeneration ?? 0),
    enabled: source !== null,
    staleTime: 0,
    gcTime: 0,
    meta: { errorMode: 'inline' },
  });
}

/** Tải tệp gốc của tài liệu nguồn; lỗi trả về để popup báo "không còn mở được". */
export function useDownloadOriginal() {
  return useAppMutation({
    mutationFn: ({ documentId, fileName }: { documentId: number; fileName: string }) => knowledgeSourceApi.downloadOriginal(documentId, fileName),
    errorMode: 'inline',
  });
}

/**
 * Tối đa 3 tài liệu liên quan tới mẫu đơn đang soạn hoặc đơn đang xem.
 * @param enabled `false` khi gói không bật trợ lý ảo hoặc người xem thiếu quyền hỏi — không gọi máy chủ.
 */
export function useRelatedDocuments(target: RelatedDocumentsTarget, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.knowledgeSource.related(target),
    queryFn: () => knowledgeSourceApi.relatedDocuments(target),
    enabled,
    retry: false,
    meta: { errorMode: 'silent' },
  });
}
