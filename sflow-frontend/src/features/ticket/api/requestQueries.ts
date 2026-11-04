/**
 * Hook dữ liệu của trang Đề nghị chờ tôi quyết định: hai danh sách (chuyển việc, huỷ đơn) theo tab và bốn thao tác quyết.
 * Mỗi quyết định làm mới cả nhóm đơn (đề nghị, chi tiết đơn, danh sách) và chuông thông báo.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { REFRESH_ON_RETURN } from '@/lib/query/queryClient';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { ApproveTransferInput, RequestListQuery } from '../types/request';

import { requestApi } from './requestApi';

/** Khoá cần làm mới sau mỗi quyết định. */
const DECISION_KEYS = [queryKeys.tickets.all, queryKeys.notification.all];

/** Đề nghị chuyển việc theo tab; `enabled` `false` khi người xem không có quyền quyết loại này. */
export function useTransferRequests(query: RequestListQuery, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.tickets.requests('transfer', query),
    queryFn: () => requestApi.listTransferRequests(query),
    ...REFRESH_ON_RETURN,
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Đề nghị huỷ đơn theo tab; `enabled` `false` khi người xem không có quyền quyết loại này. */
export function useCancelRequests(query: RequestListQuery, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.tickets.requests('cancel', query),
    queryFn: () => requestApi.listCancelRequests(query),
    ...REFRESH_ON_RETURN,
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Chấp thuận đề nghị chuyển việc; lỗi trả về để popup hiện. */
export function useApproveTransfer() {
  return useAppMutation({
    mutationFn: ({ id, ...input }: ApproveTransferInput & { id: number }) => requestApi.approveTransferRequest(id, input),
    successCode: 'MSG-01',
    invalidate: DECISION_KEYS,
    errorMode: 'inline',
  });
}

/** Từ chối đề nghị chuyển việc. */
export function useRejectTransfer() {
  return useAppMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => requestApi.rejectTransferRequest(id, reason),
    successCode: 'MSG-01',
    invalidate: DECISION_KEYS,
    errorMode: 'inline',
  });
}

/** Chấp thuận đề nghị huỷ đơn. */
export function useApproveCancel() {
  return useAppMutation({
    mutationFn: ({ id, note }: { id: number; note: string | null }) => requestApi.approveCancelRequest(id, note),
    successCode: 'MSG-01',
    invalidate: DECISION_KEYS,
    errorMode: 'inline',
  });
}

/** Từ chối đề nghị huỷ đơn. */
export function useRejectCancel() {
  return useAppMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => requestApi.rejectCancelRequest(id, reason),
    successCode: 'MSG-01',
    invalidate: DECISION_KEYS,
    errorMode: 'inline',
  });
}
