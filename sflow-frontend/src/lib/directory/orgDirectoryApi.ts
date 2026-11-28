/**
 * Cổng danh mục tổ chức rút gọn: cây đơn vị, danh sách vai trò, danh mục chức danh — phần các ô chọn ở feature khác cần
 * (ví dụ trang cấu hình bước quy trình chọn bộ phận, vai trò). Màn quản lý tổ chức có cổng đầy đủ riêng ở features/organization.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { DirectoryDepartment, DirectoryPosition, DirectoryRole } from '@/types/directory';

import { orgDirectoryHttpApi } from './orgDirectoryHttpApi';

/** Các thao tác đọc danh mục tổ chức. */
export interface OrgDirectoryApi {
  /** Cả cây đơn vị lồng nhau. */
  getDepartmentTree(): Promise<DirectoryDepartment[]>;
  /** Mọi vai trò của doanh nghiệp, sắp theo tên. */
  listRoles(): Promise<DirectoryRole[]>;
  /** Mọi chức danh, sắp theo thứ bậc. */
  listPositions(): Promise<DirectoryPosition[]>;
}

/** Cổng danh mục tổ chức — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const orgDirectoryApi = selectAdapter<OrgDirectoryApi>(orgDirectoryHttpApi, () =>
  import('@/testing/mocks/orgDirectoryMockApi').then((m) => m.orgDirectoryMockApi),
);
