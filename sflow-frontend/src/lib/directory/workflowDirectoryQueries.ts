/** Hook đọc danh mục quy trình rút gọn cho ô chọn ở feature khác: các quy trình đang dùng. */
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';

import { workflowDirectoryApi } from './workflowDirectoryApi';

/** Các quy trình đang dùng cho ô chọn quy trình áp dụng. */
export function usePublishedWorkflows() {
  return useQuery({
    queryKey: queryKeys.directory.publishedWorkflows,
    queryFn: () => workflowDirectoryApi.listPublishedWorkflows(),
    meta: { errorMode: 'inline' },
  });
}
