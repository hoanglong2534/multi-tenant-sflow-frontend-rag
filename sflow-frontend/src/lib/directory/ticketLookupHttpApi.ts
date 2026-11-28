/** Bộ điều hợp HTTP của tra đơn theo mã: gọi danh sách đơn của phạm vi với từ khoá là mã, lấy dòng trùng khít mã. */
import type { EndpointCode } from '@/lib/api/envelope';
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';

import type { LookupScope, TicketLookupApi } from './ticketLookupApi';

/** Số dòng lấy mỗi lần tra — mã đơn gần như duy nhất nên vài dòng là đủ. */
const LOOKUP_SIZE = 10;

/** Điểm cuối danh sách của từng phạm vi. */
const SCOPE_ENDPOINTS: Record<LookupScope, { endpoint: EndpointCode; path: string }> = {
  all: { endpoint: 'EP-08-08', path: '/tickets' },
  related: { endpoint: 'EP-08-11', path: '/tickets/related' },
  department: { endpoint: 'EP-08-12', path: '/tickets/department' },
};

/** Bộ điều hợp HTTP của cổng tra đơn theo mã. */
export const ticketLookupHttpApi: TicketLookupApi = {
  findInScope: async (scope, ticketCode) => {
    const { endpoint, path } = SCOPE_ENDPOINTS[scope];
    const page = await http.getPage<{ id: number; ticketCode: string | null }>(endpoint, apiPaths.tenant(path), {
      params: toPageParams({ page: 0, size: LOOKUP_SIZE, q: ticketCode }),
    });
    const wanted = ticketCode.trim().toUpperCase();
    return page.items.find((row) => row.ticketCode?.toUpperCase() === wanted)?.id ?? null;
  },
};
