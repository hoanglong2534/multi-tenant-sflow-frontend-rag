/**
 * Bộ điều hợp MOCK của danh mục quy trình rút gọn: lấy lại danh sách quy trình của bộ mock quy trình (chỉ quy trình đang
 * dùng). Người tạo, sửa mẫu đơn cũng được đọc — không thì không chọn được quy trình áp dụng.
 */
import type { WorkflowDirectoryApi } from '@/lib/directory/workflowDirectoryApi';

import { workflowMockApi } from './workflowMockApi';

/** Số dòng tối đa một lần lấy. */
const LIST_LIMIT = 100;

/** Bộ điều hợp mock của cổng danh mục quy trình. */
export const workflowDirectoryMockApi: WorkflowDirectoryApi = {
  async listPublishedWorkflows() {
    const page = await workflowMockApi.listWorkflows({ page: 0, size: LIST_LIMIT, status: ['PUBLISHED'] });
    return page.items
      .map(({ id, workflowCode, workflowName, stepCount }) => ({ id, workflowCode, workflowName, stepCount }))
      .sort((a, b) => a.workflowName.localeCompare(b.workflowName, 'vi'));
  },
};
