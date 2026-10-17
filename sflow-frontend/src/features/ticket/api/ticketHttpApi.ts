/** Bộ điều hợp HTTP của đơn từ — gọi máy chủ thật theo đúng đường dẫn tài liệu API. */
import type { EndpointCode, PageMeta } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  CatalogGroup,
  ComposeForm,
  PathPreview,
  TicketAttachment,
  TicketDetail,
  TicketListQuery,
  TicketQuota,
  TicketRow,
  TicketScope,
  TimelineEntry,
} from '../types/ticket';

import type { TicketApi } from './ticketApi';

/** Đường dẫn một đơn. */
const ticketPath = (id: number, rest = '') => apiPaths.tenant(`/tickets/${id}${rest}`);

/** Đường dẫn và mã điểm cuối của từng phạm vi danh sách đơn. */
const LIST_ENDPOINTS: Record<TicketScope, { endpoint: EndpointCode; path: string }> = {
  all: { endpoint: 'EP-08-08', path: '/tickets' },
  mine: { endpoint: 'EP-08-09', path: '/tickets/mine' },
  assigned: { endpoint: 'EP-08-10', path: '/tickets/assigned' },
  related: { endpoint: 'EP-08-11', path: '/tickets/related' },
  department: { endpoint: 'EP-08-12', path: '/tickets/department' },
};

/** Dựng tham số truy vấn của danh sách đơn; bộ lọc nhiều giá trị viết lặp. */
function listParams({ status, categoryId, formId, submittedFrom, submittedTo, departmentId, overdueOnly, ...page }: TicketListQuery) {
  return toPageParams(page, {
    status,
    categoryId: categoryId?.map(String),
    formId: formId?.map(String),
    submittedFrom,
    submittedTo,
    departmentId: departmentId === undefined ? undefined : String(departmentId),
    overdueOnly: overdueOnly ? 'true' : undefined,
  });
}

/** Bộ điều hợp HTTP của cổng đơn từ. */
export const ticketHttpApi: TicketApi = {
  getCatalog: async ({ q, categoryId }) => {
    const params = { q: q?.trim() || undefined, categoryId };
    const result = await http.getPage<CatalogGroup>('EP-08-01', apiPaths.tenant('/tickets/form-catalog'), { params });
    // Hạn mức số đơn tháng đi trong `meta` — tài liệu API chưa có, giao diện tự thêm, đang chờ duyệt (EP-08-01)
    const meta = result.meta as PageMeta & { quota: TicketQuota };
    return { groups: result.items, quota: meta.quota };
  },
  getComposeForm: (formId) => http.get<ComposeForm>('EP-08-02', apiPaths.tenant(`/tickets/form-catalog/${formId}`)),
  createDraft: (input) => http.post<TicketDetail>('EP-08-03', apiPaths.tenant('/tickets'), input),
  updateDraft: (id, input) => http.put<TicketDetail>('EP-08-04', ticketPath(id), input),
  deleteDraft: (id) => http.delete<void>('EP-08-05', ticketPath(id)),
  previewPath: (input) => http.post<PathPreview>('EP-08-06', apiPaths.tenant('/tickets/path-preview'), input),
  submitTicket: (id, input) => http.post<TicketDetail>('EP-08-07', ticketPath(id, '/submit'), input),
  listTickets: (scope, query) => {
    const { endpoint, path } = LIST_ENDPOINTS[scope];
    return http.getPage<TicketRow>(endpoint, apiPaths.tenant(path), { params: listParams(query) });
  },
  exportTickets: (scope, query) => {
    const params = listParams(query);
    params.set('scope', scope);
    return http.download('EP-08-13', apiPaths.tenant('/tickets/export'), 'don-tu.xlsx', { params });
  },
  getTicket: (id) => http.get<TicketDetail>('EP-08-14', ticketPath(id)),
  getTimeline: (id, round) => http.get<TimelineEntry[]>('EP-08-15', ticketPath(id, '/timeline'), { params: { round } }),
  recallTicket: (id, input) => http.post<TicketDetail>('EP-08-23', ticketPath(id, '/recall'), input),
  requestCancel: (id, reason) => http.post<void>('EP-08-24', ticketPath(id, '/cancel-requests'), { reason }),
  uploadAttachment: (id, fieldKey, file) => {
    const body = new FormData();
    body.append('file', file);
    body.append('fieldKey', fieldKey);
    return http.post<TicketAttachment>('EP-08-43', ticketPath(id, '/attachments'), body);
  },
  downloadAttachment: (id, attachmentId, fileName) => http.download('EP-08-44', ticketPath(id, `/attachments/${attachmentId}`), fileName),
  deleteAttachment: (id, attachmentId) => http.delete<void>('EP-08-45', ticketPath(id, `/attachments/${attachmentId}`)),
};
