/**
 * Cổng kho tri thức: bảng tài liệu, chi tiết, tải lên từng tệp, sửa thông tin, đổi phạm vi được đọc, thay tệp, xử lý lại,
 * tải tệp gốc, xoá và danh sách đoạn. Tải lên và thay tệp chỉ đưa tài liệu vào hàng đợi — việc đánh chỉ mục chạy nền,
 * trang hỏi lại chi tiết để theo dõi.
 */
import type { DownloadedFile } from '@/lib/api/download';
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type {
  KnowledgeChunk,
  KnowledgeChunkQuery,
  KnowledgeDetail,
  KnowledgeInfoInput,
  KnowledgePage,
  KnowledgeQuery,
  KnowledgeRow,
  KnowledgeScopeInput,
  KnowledgeUploadMeta,
  UploadProgressHandler,
} from '../types/knowledge';

import { knowledgeHttpApi } from './knowledgeHttpApi';

/** Các thao tác với kho tri thức. */
export interface KnowledgeApi {
  /** Một trang bảng tài liệu kèm số liệu đầu trang. */
  listDocuments(query: KnowledgeQuery): Promise<KnowledgePage>;
  /** Chi tiết một tài liệu kèm tiến trình và lịch sử xử lý. */
  getDocument(id: number): Promise<KnowledgeDetail>;
  /** Tải một tệp lên và đưa vào hàng đợi đánh chỉ mục. */
  uploadDocument(file: File, meta: KnowledgeUploadMeta, onProgress?: UploadProgressHandler): Promise<KnowledgeRow>;
  /** Sửa tên, mô tả. */
  updateDocument(id: number, input: KnowledgeInfoInput): Promise<KnowledgeDetail>;
  /** Đổi phạm vi được đọc — có hiệu lực từ câu hỏi kế tiếp. */
  updateScope(id: number, scope: KnowledgeScopeInput): Promise<KnowledgeDetail>;
  /** Thay tệp; bản cũ vẫn dùng được tới khi bản mới xử lý xong. */
  replaceFile(id: number, file: File, onProgress?: UploadProgressHandler): Promise<KnowledgeDetail>;
  /** Đưa tài liệu lỗi về hàng đợi, đặt lại số lần thử. */
  reindexDocument(id: number): Promise<KnowledgeDetail>;
  /** Tải tệp gốc; `fileName` là tên dùng khi máy chủ không gửi tên tệp. */
  downloadDocument(id: number, fileName: string): Promise<DownloadedFile>;
  /** Xoá tài liệu và gỡ mọi đoạn khỏi kho. */
  deleteDocument(id: number): Promise<void>;
  /** Một trang các đoạn của tài liệu, theo thứ tự xuất hiện. */
  listChunks(id: number, query: KnowledgeChunkQuery): Promise<Page<KnowledgeChunk>>;
}

/** Cổng kho tri thức — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const knowledgeApi = selectAdapter<KnowledgeApi>(knowledgeHttpApi, () =>
  import('@/testing/mocks/knowledgeMockApi').then((m) => m.knowledgeMockApi),
);
