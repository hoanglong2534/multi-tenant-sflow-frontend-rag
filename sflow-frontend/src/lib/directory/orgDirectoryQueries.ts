/** Hook đọc danh mục tổ chức rút gọn cho ô chọn ở feature khác: cây đơn vị, vai trò, chức danh. */
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';

import { orgDirectoryApi } from './orgDirectoryApi';

/** Cây đơn vị cho ô chọn bộ phận. */
export function useDirectoryDepartmentTree() {
  return useQuery({
    queryKey: queryKeys.directory.departmentTree,
    queryFn: () => orgDirectoryApi.getDepartmentTree(),
    meta: { errorMode: 'inline' },
  });
}

/** Mọi vai trò của doanh nghiệp cho ô chọn vai trò. */
export function useDirectoryRoles() {
  return useQuery({
    queryKey: queryKeys.directory.roles,
    queryFn: () => orgDirectoryApi.listRoles(),
    meta: { errorMode: 'inline' },
  });
}

/** Mọi chức danh kèm thứ bậc. */
export function useDirectoryPositions() {
  return useQuery({
    queryKey: queryKeys.directory.positions,
    queryFn: () => orgDirectoryApi.listPositions(),
    meta: { errorMode: 'inline' },
  });
}
