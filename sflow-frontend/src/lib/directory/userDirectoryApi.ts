/**
 * CỔNG danh bạ người dùng trong tenant — EP-05-22 `GET /api/t/users` (07 §8, quyền `USER_VIEW`), chỉ phần ô chọn người cần.
 * Đặt ở lib/ vì ô chọn người dùng ở nhiều feature (SCR-38, SCR-31-M1, SCR-47); màn quản lý nhân viên SCR-35 (L06) có cổng
 * đầy đủ riêng ở features/organization.
 */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { UserSummary } from '@/types/directory';
import type { UserStatus } from '@/types/enums';

import { userDirectoryHttpApi } from './userDirectoryHttpApi';

/** Tham số tìm người. */
export interface UserDirectoryQuery {
  /** Từ khoá tìm trên họ tên, tên đăng nhập, thư — không phân biệt hoa thường và dấu. */
  q?: string;
  /** Chỉ lấy các trạng thái này; bỏ trống thì máy chủ chỉ trả người đang hoạt động. */
  status?: UserStatus[];
  /** Số gợi ý tối đa. */
  size?: number;
}

/** Các thao tác với danh bạ người dùng mà giao diện cần. */
export interface UserDirectoryApi {
  /** Tìm người trong tenant theo từ khoá, sắp theo họ tên (EP-05-22). */
  searchUsers(query: UserDirectoryQuery): Promise<Page<UserSummary>>;
}

/** Cổng danh bạ người dùng — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const userDirectoryApi = selectAdapter<UserDirectoryApi>(userDirectoryHttpApi, () =>
  import('@/testing/mocks/userDirectoryMockApi').then((m) => m.userDirectoryMockApi),
);
