/** Cổng cấp tổ chức: đọc danh mục cấp, thêm, sửa tên, đổi thứ tự, xoá cấp chưa có đơn vị. */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { OrgLevel, OrgLevelInput } from '../types/organization';

import { orgLevelHttpApi } from './orgLevelHttpApi';

/** Các thao tác với cấp tổ chức. */
export interface OrgLevelApi {
  /** Mọi cấp, sắp theo thứ tự cấp, kèm số đơn vị đang dùng từng cấp. */
  listOrgLevels(): Promise<OrgLevel[]>;
  /** Thêm cấp mới ở cuối; đã đủ 5 cấp hoặc trùng tên → lỗi. */
  createOrgLevel(input: OrgLevelInput): Promise<OrgLevel>;
  /** Sửa tên và mô tả của một cấp. */
  updateOrgLevel(id: number, input: OrgLevelInput): Promise<OrgLevel>;
  /**
   * Đánh lại thứ tự cho mọi cấp.
   * @param orderedIds khoá của đủ mọi cấp, theo thứ tự mới từ cao xuống thấp.
   */
  reorderOrgLevels(orderedIds: number[]): Promise<OrgLevel[]>;
  /** Xoá cấp không còn đơn vị nào dùng. */
  deleteOrgLevel(id: number): Promise<void>;
}

/** Cổng cấp tổ chức — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const orgLevelApi = selectAdapter<OrgLevelApi>(orgLevelHttpApi, () =>
  import('@/testing/mocks/orgLevelMockApi').then((m) => m.orgLevelMockApi),
);
