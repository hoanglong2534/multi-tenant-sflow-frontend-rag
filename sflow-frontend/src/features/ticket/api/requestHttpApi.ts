/** Bộ điều hợp HTTP của đề nghị chuyển việc và đề nghị huỷ đơn — gọi máy chủ thật theo đúng đường dẫn tài liệu API. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { CancelRequestRow, RequestListQuery, TransferRequestRow } from '../types/request';

import type { RequestApi } from './requestApi';

/** Tham số truy vấn của danh sách đề nghị. */
function listParams({ status, ...page }: RequestListQuery) {
  return toPageParams(page, { status });
}

/** Bộ điều hợp HTTP của cổng đề nghị. */
export const requestHttpApi: RequestApi = {
  listTransferRequests: (query) => http.getPage<TransferRequestRow>('EP-08-31', apiPaths.tenant('/tickets/transfer-requests'), { params: listParams(query) }),
  approveTransferRequest: (id, input) => http.post<void>('EP-08-32', apiPaths.tenant(`/tickets/transfer-requests/${id}/approve`), input),
  rejectTransferRequest: (id, reason) => http.post<void>('EP-08-33', apiPaths.tenant(`/tickets/transfer-requests/${id}/reject`), { reason }),
  listCancelRequests: (query) => http.getPage<CancelRequestRow>('EP-08-34', apiPaths.tenant('/tickets/cancel-requests'), { params: listParams(query) }),
  approveCancelRequest: (id, note) => http.post<void>('EP-08-35', apiPaths.tenant(`/tickets/cancel-requests/${id}/approve`), { note }),
  rejectCancelRequest: (id, reason) => http.post<void>('EP-08-36', apiPaths.tenant(`/tickets/cancel-requests/${id}/reject`), { reason }),
};
