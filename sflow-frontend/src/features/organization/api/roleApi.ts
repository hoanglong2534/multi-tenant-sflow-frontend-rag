/**
 * Cổng vai trò. Hiện chỉ có phần đọc danh sách — để chọn vai trò mặc định của chức danh; tạo, sửa, xoá vai trò thêm vào
 * cổng này khi dựng các trang vai trò.
 */
import type { Page, PageQuery } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { RoleOption } from '../types/organization';

import { roleHttpApi } from './roleHttpApi';

/** Các thao tác với vai trò. */
export interface RoleApi {
  /** Một trang danh sách vai trò kèm số quyền và số người giữ. */
  listRoles(query: PageQuery): Promise<Page<RoleOption>>;
}

/** Cổng vai trò — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const roleApi = selectAdapter<RoleApi>(roleHttpApi, () => import('@/testing/mocks/roleMockApi').then((m) => m.roleMockApi));
