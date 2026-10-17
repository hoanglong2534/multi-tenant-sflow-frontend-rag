/** Bộ điều hợp HTTP của danh mục quy trình rút gọn: gọi API danh sách quy trình, chỉ lấy quy trình đang dùng. */
import { http } from '@/lib/api/http';
import { toPageParams } from '@/lib/api/pagination';
import { apiPaths } from '@/lib/api/paths';
import type { DirectoryWorkflow } from '@/types/directory';

import type { WorkflowDirectoryApi } from './workflowDirectoryApi';

/** Số dòng tối đa một lần lấy — doanh nghiệp hiếm khi có nhiều quy trình đang dùng hơn. */
const LIST_LIMIT = 100;

/** Bộ điều hợp HTTP của danh mục quy trình — gọi máy chủ thật. */
export const workflowDirectoryHttpApi: WorkflowDirectoryApi = {
  listPublishedWorkflows: async () => {
    const page = await http.getPage<DirectoryWorkflow>('EP-07-01', apiPaths.tenant('/workflows'), {
      params: toPageParams({ page: 0, size: LIST_LIMIT, sort: ['workflowCode,asc'] }, { status: ['PUBLISHED'] }),
    });
    return [...page.items].sort((a, b) => a.workflowName.localeCompare(b.workflowName, 'vi'));
  },
};
