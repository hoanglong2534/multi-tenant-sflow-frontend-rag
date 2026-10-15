/** Hook dữ liệu của màn kiểm chứng cô lập — SCR-28. Mỗi khối lỗi riêng, tại chỗ, khối khác vẫn dùng được (02 SCR-28 mục f). */
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';

import type { NameCollisionQuery, ProbeType } from '../types/isolation';

import { isolationApi } from './isolationApi';

/**
 * Khối ① phạm vi tenant — tự tải khi mở màn.
 * @param enabled `false` ở cây quản trị nền tảng: System Admin không có vùng dữ liệu tenant để kiểm.
 */
export function useIsolationStatus(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.isolation.status,
    queryFn: () => isolationApi.getIsolationStatus(),
    enabled,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Khối ① phạm vi nền tảng — các bể kết nối đang mở.
 * @param enabled `false` ở cây tenant.
 */
export function useTenantPools(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.isolation.pools,
    queryFn: () => isolationApi.listTenantPools(),
    enabled,
    meta: { errorMode: 'inline' },
  });
}

/** Khối ②: thử đọc một định danh. */
export function useProbe() {
  return useAppMutation({
    mutationFn: ({ type, id }: { type: ProbeType; id: number }) => isolationApi.probe(type, id),
    errorMode: 'inline',
  });
}

/** Khối ③: gọi lại kèm mã tenant giả trên đường dẫn. */
export function useCallWithPathTenant() {
  return useAppMutation({
    mutationFn: (fakeTenantCode: string) => isolationApi.callWithPathTenant(fakeTenantCode),
    errorMode: 'inline',
  });
}

/** Khối ④: đối chiếu trùng mã đơn vị, tên đăng nhập. */
export function useNameCollision() {
  return useAppMutation({
    mutationFn: (query: NameCollisionQuery) => isolationApi.checkNameCollision(query),
    errorMode: 'inline',
  });
}
