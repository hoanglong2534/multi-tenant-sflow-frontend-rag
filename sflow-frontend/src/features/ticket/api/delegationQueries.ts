/** Hook dữ liệu của trang Uỷ quyền phê duyệt: danh sách uỷ quyền, người được uỷ quyền khả dĩ và bốn thao tác ghi. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { DelegationInput } from '../types/request';

import { delegationApi } from './delegationApi';

/** Khoá cần làm mới sau mỗi thao tác ghi. */
const DELEGATION_KEYS = [queryKeys.tickets.delegations, queryKeys.notification.all];

/** Uỷ quyền mình đã khai và người khác giao cho mình. */
export function useDelegations() {
  return useQuery({
    queryKey: queryKeys.tickets.delegations,
    queryFn: () => delegationApi.listDelegations(),
    meta: { errorMode: 'inline' },
  });
}

/** Người được uỷ quyền khả dĩ, lọc theo họ tên; `enabled` `false` = popup chưa mở. */
export function useDelegationCandidates(q: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.tickets.delegationCandidates(q),
    queryFn: () => delegationApi.getCandidates(q),
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Khai uỷ quyền (`id` `null`) hoặc sửa uỷ quyền đã có; lỗi trả về để popup hiện. */
export function useSaveDelegation() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number | null; input: DelegationInput }) =>
      id === null ? delegationApi.createDelegation(input) : delegationApi.updateDelegation(id, input),
    successCode: 'MSG-01',
    invalidate: DELEGATION_KEYS,
    errorMode: 'inline',
  });
}

/** Huỷ sớm uỷ quyền đang hiệu lực. */
export function useCancelDelegation() {
  return useAppMutation({
    mutationFn: (id: number) => delegationApi.cancelDelegation(id),
    successCode: 'MSG-01',
    invalidate: DELEGATION_KEYS,
  });
}

/** Xoá uỷ quyền sắp tới chưa phát sinh bước. */
export function useDeleteDelegation() {
  return useAppMutation({
    mutationFn: (id: number) => delegationApi.deleteDelegation(id),
    invalidate: DELEGATION_KEYS,
  });
}
