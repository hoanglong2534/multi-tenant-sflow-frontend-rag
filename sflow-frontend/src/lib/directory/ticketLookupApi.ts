/**
 * Cổng tra đơn theo mã cho ô tìm mã đơn ở thanh trên: tìm đúng một mã đơn trong một phạm vi xem (toàn bộ, liên quan tới tôi,
 * đơn vị tôi phụ trách) qua chính các danh sách đơn — không có điểm cuối riêng. Màn đơn từ có cổng đầy đủ ở features/ticket.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import { ticketLookupHttpApi } from './ticketLookupHttpApi';

/** Phạm vi tra mã đơn: toàn bộ đơn · đơn liên quan tới tôi · đơn của đơn vị tôi phụ trách. */
export type LookupScope = 'all' | 'related' | 'department';

/** Các thao tác tra đơn theo mã. */
export interface TicketLookupApi {
  /**
   * Tìm đơn có đúng mã này trong một phạm vi xem.
   * @returns khoá đơn; `null` khi phạm vi không có đơn mang mã đó.
   */
  findInScope(scope: LookupScope, ticketCode: string): Promise<number | null>;
}

/** Cổng tra đơn theo mã — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const ticketLookupApi = selectAdapter<TicketLookupApi>(ticketLookupHttpApi, () =>
  import('@/testing/mocks/ticketLookupMockApi').then((m) => m.ticketLookupMockApi),
);
