/**
 * Cổng vai trò: danh sách vai trò kèm số quyền và số người giữ, xem, tạo, sửa, xoá vai trò, và danh mục quyền cố định gom
 * theo nhóm. Danh sách vai trò cũng dùng cho ô chọn vai trò mặc định của chức danh.
 */
import type { Page, PageQuery } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { PermissionGroupData, RoleDetail, RoleInput, RoleRow } from '../types/rbac';

import { roleHttpApi } from './roleHttpApi';

/** Các thao tác với vai trò. */
export interface RoleApi {
  /** Một trang danh sách vai trò kèm số quyền và số người giữ. */
  listRoles(query: PageQuery): Promise<Page<RoleRow>>;
  /** Một vai trò kèm tập mã quyền. */
  getRole(id: number): Promise<RoleDetail>;
  /** Tạo vai trò; trùng mã → lỗi. */
  createRole(input: RoleInput): Promise<RoleDetail>;
  /** Sửa vai trò và ghi lại toàn bộ tập quyền; mã gửi lên bị bỏ qua. Vai trò hệ thống → bị từ chối. */
  updateRole(id: number, input: RoleInput): Promise<RoleDetail>;
  /** Xoá vai trò không còn người giữ. */
  deleteRole(id: number): Promise<void>;
  /** Danh mục quyền cố định gom theo nhóm, tên theo ngôn ngữ giao diện. */
  listPermissionGroups(): Promise<PermissionGroupData[]>;
}

/** Cổng vai trò — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const roleApi = selectAdapter<RoleApi>(roleHttpApi, () => import('@/testing/mocks/roleMockApi').then((m) => m.roleMockApi));
