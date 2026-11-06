/** Bộ điều hợp HTTP của uỷ quyền phê duyệt — gọi máy chủ thật theo đúng đường dẫn tài liệu API. */
import { http, isObject, requireShape } from '@/lib/api/http';
import { apiPaths } from '@/lib/api/paths';

import type { DelegationOverview } from '../types/request';
import type { CandidatePerson } from '../types/ticket';

import type { DelegationApi } from './delegationApi';

/** Đường dẫn một uỷ quyền. */
const delegationPath = (id: number, rest = '') => apiPaths.tenant(`/tickets/delegations/${id}${rest}`);

/** Phản hồi danh sách uỷ quyền có đủ hai khối (của tôi giao, người khác giao cho tôi). */
function isDelegationOverview(value: unknown): boolean {
  return isObject(value) && Array.isArray(value.given) && Array.isArray(value.received);
}

/** Bộ điều hợp HTTP của cổng uỷ quyền. */
export const delegationHttpApi: DelegationApi = {
  async listDelegations() {
    const overview = await http.get<DelegationOverview>('EP-08-37', apiPaths.tenant('/tickets/delegations'));
    return requireShape('EP-08-37', overview, isDelegationOverview);
  },
  getCandidates: (q) => http.getList<CandidatePerson>('EP-08-38', apiPaths.tenant('/tickets/delegations/candidates'), { params: { q: q.trim() || undefined } }),
  createDelegation: (input) => http.post<void>('EP-08-39', apiPaths.tenant('/tickets/delegations'), input),
  updateDelegation: (id, input) => http.put<void>('EP-08-40', delegationPath(id), input),
  cancelDelegation: (id) => http.post<void>('EP-08-41', delegationPath(id, '/cancel')),
  deleteDelegation: (id) => http.delete<void>('EP-08-42', delegationPath(id)),
};
