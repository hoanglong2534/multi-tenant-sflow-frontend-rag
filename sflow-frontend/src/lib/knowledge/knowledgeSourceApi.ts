/**
 * Cổng nguồn tri thức dùng chung: kiểm lại một tài liệu nguồn còn mở được không (mỗi lần mở popup nguồn), tải tệp gốc, và
 * tìm tài liệu liên quan tới loại đơn đang soạn hoặc đang xử lý. Tìm tài liệu liên quan không gọi dịch vụ trả lời và không
 * tính lượt hỏi.
 */
import type { DownloadedFile } from '@/lib/api/download';
import { selectAdapter } from '@/lib/api/selectAdapter';

import { knowledgeSourceHttpApi } from './knowledgeSourceHttpApi';
import type { KnowledgeExcerpt, RelatedDocumentsTarget, SourceAvailability } from './sourceTypes';

/** Các thao tác với nguồn tri thức. */
export interface KnowledgeSourceApi {
  /** Kiểm lại quyền đọc và bản tệp hiện hành của tài liệu nguồn. */
  checkSource(documentId: number, fileGeneration: number): Promise<SourceAvailability>;
  /** Tải tệp gốc; `fileName` là tên dùng khi máy chủ không gửi tên tệp. */
  downloadOriginal(documentId: number, fileName: string): Promise<DownloadedFile>;
  /** Tối đa 3 tài liệu liên quan, mỗi tài liệu kèm đoạn liên quan nhất — chỉ tài liệu người xem được đọc và đã dùng được. */
  relatedDocuments(target: RelatedDocumentsTarget): Promise<KnowledgeExcerpt[]>;
}

/** Cổng nguồn tri thức — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const knowledgeSourceApi = selectAdapter<KnowledgeSourceApi>(knowledgeSourceHttpApi, () =>
  import('@/testing/mocks/knowledgeSourceMockApi').then((m) => m.knowledgeSourceMockApi),
);
