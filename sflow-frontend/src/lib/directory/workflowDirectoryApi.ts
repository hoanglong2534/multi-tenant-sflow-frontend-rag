/**
 * Cổng danh mục quy trình rút gọn: các quy trình đang dùng — phần ô chọn "quy trình áp dụng" của trang mẫu đơn cần. Màn quản
 * lý quy trình có cổng đầy đủ riêng ở features/workflow.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { DirectoryWorkflow } from '@/types/directory';

import { workflowDirectoryHttpApi } from './workflowDirectoryHttpApi';

/** Các thao tác đọc danh mục quy trình. */
export interface WorkflowDirectoryApi {
  /** Mọi quy trình đang dùng, sắp theo tên. */
  listPublishedWorkflows(): Promise<DirectoryWorkflow[]>;
}

/** Cổng danh mục quy trình — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const workflowDirectoryApi = selectAdapter<WorkflowDirectoryApi>(workflowDirectoryHttpApi, () =>
  import('@/testing/mocks/workflowDirectoryMockApi').then((m) => m.workflowDirectoryMockApi),
);
