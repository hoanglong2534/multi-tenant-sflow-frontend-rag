/** Bộ điều hợp HTTP của kho tri thức — gọi máy chủ thật. */
import type { PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  KnowledgeChunk,
  KnowledgeDetail,
  KnowledgeRow,
  KnowledgeSummary,
  UploadProgressHandler,
} from '../types/knowledge';

import type { KnowledgeApi } from './knowledgeApi';

/** Đường dẫn một tài liệu. */
const documentPath = (id: number, rest = '') =>
  apiPaths.tenant(`/assistant/knowledge/documents/${id}${rest}`);
const PERCENT = 100;

/** Phần sự kiện tiến trình tải lên mà trang cần: đã gửi bao nhiêu byte trên tổng bao nhiêu. */
interface UploadProgressEvent {
  /** Số byte đã gửi. */
  loaded: number;
  /** Tổng số byte của tệp; trình duyệt không biết thì bỏ trống. */
  total?: number;
}

/** Đổi sự kiện tải lên của lớp gọi HTTP thành phần trăm cho trang. */
function progressListener(file: File, onProgress: UploadProgressHandler | undefined) {
  if (!onProgress) return undefined;
  return (event: UploadProgressEvent) => {
    const total = event.total ?? file.size;
    if (total > 0) onProgress(Math.min(PERCENT, Math.round((event.loaded * PERCENT) / total)));
  };
}

/** Bộ điều hợp HTTP của cổng kho tri thức. */
export const knowledgeHttpApi: KnowledgeApi = {
  listDocuments: async ({ status, stage, scopeType, fileType, flaggedOnly, ...page }) => {
    const params = toPageParams(page, {
      status,
      stage,
      scopeType,
      fileType,
      flaggedOnly: flaggedOnly ? 'true' : undefined,
    });
    const result = await http.getPage<KnowledgeRow>(
      'EP-11-01',
      apiPaths.tenant('/assistant/knowledge/documents'),
      { params },
    );
    // Số liệu đầu trang đi trong `meta` — tài liệu API chưa có, giao diện tự thêm, đang chờ duyệt (EP-11-01)
    const meta = result.meta as PageMeta & { summary: KnowledgeSummary };
    return { ...result, summary: meta.summary };
  },
  getDocument: (id) => http.get<KnowledgeDetail>('EP-11-03', documentPath(id)),
  uploadDocument: (file, meta, onProgress) => {
    if (meta.scopeType !== 'ALL') {
      throw new Error('Backend currently supports only ALL knowledge-document scope');
    }
    const body = new FormData();
    body.append('file', file);
    body.append('title', meta.docName);
    if (meta.description) body.append('description', meta.description);
    body.append('scope', 'ALL');
    return http.post<KnowledgeRow>('EP-11-02', apiPaths.tenant('/assistant/knowledge/documents'), body, {
      onUploadProgress: progressListener(file, onProgress),
    });
  },
  updateDocument: (id, input) => http.put<KnowledgeDetail>('EP-11-04', documentPath(id), input),
  updateScope: (id, scope) => http.put<KnowledgeDetail>('EP-11-05', documentPath(id, '/scope'), scope),
  replaceFile: (id, file, onProgress) => {
    const body = new FormData();
    body.append('file', file);
    return http.put<KnowledgeDetail>('EP-11-06', documentPath(id, '/file'), body, {
      onUploadProgress: progressListener(file, onProgress),
    });
  },
  reindexDocument: (id) => http.post<KnowledgeDetail>('EP-11-07', documentPath(id, '/reindex')),
  downloadDocument: (id, fileName) => http.download('EP-11-08', documentPath(id, '/file'), fileName),
  deleteDocument: (id) => http.delete<void>('EP-11-09', documentPath(id)),
  // Danh sách đoạn chưa có điểm cuối trong tài liệu API — giao diện tự đặt mã tạm, đang chờ duyệt (EP-11-22)
  listChunks: (id, { flaggedOnly, ...page }) =>
    http.getPage<KnowledgeChunk>('EP-11-22', documentPath(id, '/chunks'), {
      params: toPageParams(page, { flaggedOnly: flaggedOnly ? 'true' : undefined }),
    }),
};
