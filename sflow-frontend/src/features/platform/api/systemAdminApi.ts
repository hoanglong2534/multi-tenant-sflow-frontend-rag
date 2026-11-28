/** Cổng tài khoản quản trị nền tảng. Không có điểm cuối xoá — chỉ khoá. */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { SystemAdminStatus } from '@/types/enums';

import type { MailResult, SystemAdminCreateInput, SystemAdminCreateResult, SystemAdminQuery, SystemAdminRow } from '../types/operations';

import { systemAdminHttpApi } from './systemAdminHttpApi';

/** Các thao tác với tài khoản quản trị viên nền tảng. */
export interface SystemAdminApi {
  /** Một trang tài khoản quản trị. */
  listSystemAdmins(query: SystemAdminQuery): Promise<Page<SystemAdminRow>>;
  /** Tạo tài khoản và gửi thư mật khẩu tạm; tên đăng nhập hoặc thư trùng → lỗi. */
  createSystemAdmin(input: SystemAdminCreateInput): Promise<SystemAdminCreateResult>;
  /** Khoá hoặc mở khoá; khoá tài khoản đang hoạt động cuối cùng → 422 (nền tảng luôn phải còn một quản trị viên). */
  setSystemAdminStatus(id: number, targetStatus: SystemAdminStatus): Promise<SystemAdminRow>;
  /** Gỡ khoá tạm do nhập sai mật khẩu nhiều lần. */
  unlockSystemAdminLogin(id: number): Promise<SystemAdminRow>;
  /** Đặt lại mật khẩu, buộc đổi ở lần đăng nhập kế, gửi thư mật khẩu tạm. */
  resetSystemAdminPassword(id: number): Promise<MailResult>;
}

/** Cổng tài khoản quản trị nền tảng — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const systemAdminApi = selectAdapter<SystemAdminApi>(systemAdminHttpApi, () =>
  import('@/testing/mocks/systemAdminMockApi').then((m) => m.systemAdminMockApi),
);
