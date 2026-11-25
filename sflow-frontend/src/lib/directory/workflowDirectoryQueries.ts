/** Hook đọc danh mục quy trình rút gọn cho ô chọn ở feature khác: các quy trình đang dùng. */
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';

import { workflowDirectoryApi } from './workflowDirectoryApi';

/**
 * Các quy trình đang dùng cho ô chọn quy trình áp dụng.
 * @param enabled `false` thì không tải — người chỉ xem không cần ô chọn, và có thể không có quyền xem quy trình.
 */
export function usePublishedWorkflows(enabled = true) {
  return useQuery({
    queryKey: queryKeys.directory.publishedWorkflows,
    queryFn: () => workflowDirectoryApi.listPublishedWorkflows(),
    enabled,
    meta: { errorMode: 'inline' },
  });
}
