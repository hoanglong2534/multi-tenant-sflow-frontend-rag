/**
 * Cổng danh bạ người dùng trong doanh nghiệp (`GET /api/t/users`, cần quyền xem người dùng) — chỉ phần ô chọn người cần.
 * Đặt ở lib/ vì ô chọn người dùng có ở nhiều feature (nhật ký, sơ đồ tổ chức, cấu hình bước); màn quản lý nhân viên
 * sẽ có cổng đầy đủ riêng ở features/organization.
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
  /** Tìm người trong doanh nghiệp theo từ khoá, sắp theo họ tên. */
  searchUsers(query: UserDirectoryQuery): Promise<Page<UserSummary>>;
}

/** Cổng danh bạ người dùng — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const userDirectoryApi = selectAdapter<UserDirectoryApi>(userDirectoryHttpApi, () =>
  import('@/testing/mocks/userDirectoryMockApi').then((m) => m.userDirectoryMockApi),
);
