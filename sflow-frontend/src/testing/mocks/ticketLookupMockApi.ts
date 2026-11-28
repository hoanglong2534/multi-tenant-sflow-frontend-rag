/**
 * Bộ điều hợp MOCK của tra đơn theo mã: gọi lại danh sách đơn của bộ mock đơn từ với từ khoá là mã, lấy dòng trùng khít mã.
 */
import type { TicketLookupApi } from '@/lib/directory/ticketLookupApi';

import { ticketMockApi } from './ticketMockApi';

/** Số dòng lấy mỗi lần tra. */
const LOOKUP_SIZE = 10;

/** Bộ điều hợp mock của cổng tra đơn theo mã. */
export const ticketLookupMockApi: TicketLookupApi = {
  async findInScope(scope, ticketCode) {
    const page = await ticketMockApi.listTickets(scope, { page: 0, size: LOOKUP_SIZE, q: ticketCode });
    const wanted = ticketCode.trim().toUpperCase();
    return page.items.find((row) => row.ticketCode?.toUpperCase() === wanted)?.id ?? null;
  },
};
