/** Bộ điều hợp HTTP của nguồn tri thức dùng chung — gọi máy chủ thật. */
import { http } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { KnowledgeSourceApi } from './knowledgeSourceApi';
import type { KnowledgeExcerpt, SourceAvailability } from './sourceTypes';

/** Bộ điều hợp HTTP của cổng nguồn tri thức. */
export const knowledgeSourceHttpApi: KnowledgeSourceApi = {
  // Kiểm lại nguồn chưa có điểm cuối trong tài liệu API — giao diện tự đặt mã tạm, đang chờ duyệt (EP-11-23)
  checkSource: (documentId, fileGeneration) =>
    http.get<SourceAvailability>('EP-11-23', apiPaths.tenant(`/assistant/sources/${documentId}`), {
      params: { generation: fileGeneration },
    }),
  downloadOriginal: (documentId, fileName) =>
    http.download('EP-11-08', apiPaths.tenant(`/assistant/knowledge/documents/${documentId}/file`), fileName),
  relatedDocuments: (target) =>
    http.get<KnowledgeExcerpt[]>('EP-11-20', apiPaths.tenant('/assistant/related-documents'), {
      params: target,
    }),
};
