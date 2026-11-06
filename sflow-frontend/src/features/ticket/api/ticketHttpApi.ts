/** Bộ điều hợp HTTP của đơn từ — gọi máy chủ thật theo đúng đường dẫn tài liệu API. */
import type { EndpointCode, PageMeta } from '@/lib/api/envelope';
import { http, isObject, requireShape } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type {
  CandidatePerson,
  CatalogGroup,
  ComposeForm,
  PathPreview,
  QueueFilters,
  QueueRow,
  TicketAttachment,
  TicketDetail,
  TicketListQuery,
  TicketQuota,
  TicketRow,
  TicketScope,
  TimelineEntry,
} from '../types/ticket';

import type { TicketApi } from './ticketApi';

/** Số người tối đa trả về cho một ô chọn người nhận việc. */
const CANDIDATE_PAGE_SIZE = 50;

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
function listParams(query: TicketListQuery) {
  const { status, categoryId, formId, submittedFrom, submittedTo, departmentId, overdueOnly, delegationId, handledBy, awaitingMyAssignment, ...rest } = query;
  const { handledFrom, handledTo, completedFrom, completedTo, duration, ...page } = rest;
  return toPageParams(page, {
    status,
    categoryId: categoryId?.map(String),
    formId: formId?.map(String),
    submittedFrom,
    submittedTo,
    departmentId: departmentId?.map(String),
    overdueOnly: overdueOnly ? 'true' : undefined,
    delegationId: delegationId === undefined ? undefined : String(delegationId),
    awaitingMyAssignment: awaitingMyAssignment ? 'true' : undefined,
    handledBy: handledBy === undefined ? undefined : String(handledBy),
    handledFrom,
    handledTo,
    completedFrom,
    completedTo,
    duration,
  });
}

/**
 * Chi tiết đơn dùng được khi có mẫu đơn, người gửi và các danh sách trường, bước, thao tác. Máy chủ hiện trả hàng dữ liệu
 * phẳng thiếu các khối lồng này (EP-08-14) — chặn ở đây để trang báo "Không tải được dữ liệu" thay vì sập.
 */
function isTicketDetail(value: unknown): boolean {
  return (
    isObject(value) &&
    isObject(value.form) &&
    isObject(value.creator) &&
    Array.isArray(value.fields) &&
    Array.isArray(value.steps) &&
    Array.isArray(value.allowedActions)
  );
}

/** Bộ điều hợp HTTP của cổng đơn từ. */
export const ticketHttpApi: TicketApi = {
  getCatalog: async ({ q, categoryId }) => {
    const params = { q: q?.trim() || undefined, categoryId };
    const result = await http.getPage<CatalogGroup>('EP-08-01', apiPaths.tenant('/tickets/form-catalog'), { params });
    // Hạn mức số đơn tháng đi trong `meta` — tài liệu API chưa có, giao diện tự thêm, đang chờ duyệt (EP-08-01)
    const meta = result.meta as PageMeta & { quota?: TicketQuota | null };
    return { groups: result.items, quota: meta.quota ?? undefined };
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
  getTicket: async (id) => {
    const ticket = await http.get<TicketDetail>('EP-08-14', ticketPath(id));
    return requireShape('EP-08-14', ticket, isTicketDetail);
  },
  getTimeline: (id, round) => http.getList<TimelineEntry>('EP-08-15', ticketPath(id, '/timeline'), { params: { round } }),
  recallTicket: (id, input) => http.post<TicketDetail>('EP-08-23', ticketPath(id, '/recall'), input),
  requestCancel: (id, reason) => http.post<void>('EP-08-24', ticketPath(id, '/cancel-requests'), { reason }),
  approveStep: (id, input) => http.post<TicketDetail>('EP-08-16', ticketPath(id, '/approve'), input),
  rejectTicket: (id, input) => http.post<TicketDetail>('EP-08-17', ticketPath(id, '/reject'), input),
  requestRevision: (id, input) => http.post<TicketDetail>('EP-08-18', ticketPath(id, '/request-revision'), input),
  getForwardCandidates: async (id, mode, q) => {
    const params = { mode, q: q.trim() || undefined, size: CANDIDATE_PAGE_SIZE };
    const page = await http.getPage<CandidatePerson>('EP-08-19', ticketPath(id, '/forward-candidates'), { params });
    return page.items;
  },
  forwardStep: (id, input) => http.post<TicketDetail>('EP-08-20', ticketPath(id, '/forward'), input),
  getReassignCandidates: async (id, q) => {
    const params = { q: q.trim() || undefined, size: CANDIDATE_PAGE_SIZE };
    const page = await http.getPage<CandidatePerson>('EP-08-21', ticketPath(id, '/reassign-candidates'), { params });
    return page.items;
  },
  reassignStep: (id, input) => http.post<TicketDetail>('EP-08-22', ticketPath(id, '/reassign'), input),
  getTransferCandidates: (id, q) => http.getList<CandidatePerson>('EP-08-25', ticketPath(id, '/transfer-candidates'), { params: { q: q.trim() || undefined } }),
  requestTransfer: (id, input) => http.post<void>('EP-08-26', ticketPath(id, '/transfer-requests'), input),
  resubmitTicket: (id, input) => http.post<TicketDetail>('EP-08-27', ticketPath(id, '/resubmit'), input),
  cancelOwnTicket: (id, version) => http.post<TicketDetail>('EP-08-46', ticketPath(id, '/cancel'), { version }),
  getQueue: async ({ departmentId, formId, nearDueOnly, ...page }) => {
    const params = toPageParams(page, {
      departmentId: departmentId?.map(String),
      formId: formId?.map(String),
      nearDueOnly: nearDueOnly ? 'true' : undefined,
    });
    const result = await http.getPage<QueueRow>('EP-08-28', apiPaths.tenant('/tickets/queue'), { params });
    // Lựa chọn bộ lọc và cờ thuộc nhóm đi trong `meta` — tài liệu API chưa có, giao diện tự thêm, đang chờ duyệt (EP-08-28)
    const meta = result.meta as PageMeta & { filters?: QueueFilters | null };
    return { ...result, filters: meta.filters ?? undefined };
  },
  claimStep: (id, version) => http.post<TicketDetail>('EP-08-29', ticketPath(id, '/claim'), { version }),
  releaseStep: (id, version) => http.post<TicketDetail>('EP-08-30', ticketPath(id, '/release'), { version }),
  uploadAttachment: (id, fieldKey, file) => {
    const body = new FormData();
    body.append('file', file);
    body.append('fieldKey', fieldKey);
    return http.post<TicketAttachment>('EP-08-43', ticketPath(id, '/attachments'), body);
  },
  downloadAttachment: (id, attachmentId, fileName) => http.download('EP-08-44', ticketPath(id, `/attachments/${attachmentId}`), fileName),
  deleteAttachment: (id, attachmentId) => http.delete<void>('EP-08-45', ticketPath(id, `/attachments/${attachmentId}`)),
};
