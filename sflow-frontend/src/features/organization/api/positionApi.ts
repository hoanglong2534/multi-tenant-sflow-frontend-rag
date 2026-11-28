/** Cổng chức danh: danh mục chức danh kèm thứ bậc và vai trò mặc định, thêm, sửa, xoá chức danh không còn người giữ. */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { PositionInput, PositionQuery, PositionRow, PositionSaveResult } from '../types/organization';

import { positionHttpApi } from './positionHttpApi';

/** Các thao tác với chức danh. */
export interface PositionApi {
  /** Một trang danh mục chức danh. */
  listPositions(query: PositionQuery): Promise<Page<PositionRow>>;
  /** Thêm chức danh; trùng mã → lỗi. */
  createPosition(input: PositionInput): Promise<PositionSaveResult>;
  /** Sửa chức danh, thứ bậc và vai trò mặc định; mã gửi lên bị bỏ qua. */
  updatePosition(id: number, input: PositionInput): Promise<PositionSaveResult>;
  /** Xoá chức danh không còn ai giữ. */
  deletePosition(id: number): Promise<void>;
}

/** Cổng chức danh — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const positionApi = selectAdapter<PositionApi>(positionHttpApi, () =>
  import('@/testing/mocks/positionMockApi').then((m) => m.positionMockApi),
);
