/** CỔNG tài khoản quản trị nền tảng (MOD-03) — 07 §7.6, EP-03-44 → 48. Không có điểm cuối xoá — chỉ khoá (02 SCR-25). */
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { SystemAdminStatus } from '@/types/enums';

import type { MailResult, SystemAdminCreateInput, SystemAdminCreateResult, SystemAdminQuery, SystemAdminRow } from '../types/operations';

import { systemAdminHttpApi } from './systemAdminHttpApi';

/** Các thao tác với tài khoản System Admin mà SCR-25 cần. */
export interface SystemAdminApi {
  /** Một trang tài khoản quản trị (EP-03-44). */
  listSystemAdmins(query: SystemAdminQuery): Promise<Page<SystemAdminRow>>;
  /** Tạo tài khoản và gửi MAIL-07; tên đăng nhập hoặc thư trùng → MSG-61 (EP-03-45). */
  createSystemAdmin(input: SystemAdminCreateInput): Promise<SystemAdminCreateResult>;
  /** Khoá hoặc mở khoá; khoá tài khoản hoạt động cuối cùng → 422 MSG-71 (EP-03-46, BR-12). */
  setSystemAdminStatus(id: number, targetStatus: SystemAdminStatus): Promise<SystemAdminRow>;
  /** Gỡ khoá tạm do dò mật khẩu (EP-03-47). */
  unlockSystemAdminLogin(id: number): Promise<SystemAdminRow>;
  /** Đặt lại mật khẩu, buộc đổi ở lần đăng nhập kế, gửi MAIL-07 (EP-03-48). */
  resetSystemAdminPassword(id: number): Promise<MailResult>;
}

/** Cổng tài khoản quản trị nền tảng — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const systemAdminApi = selectAdapter<SystemAdminApi>(systemAdminHttpApi, () =>
  import('@/testing/mocks/systemAdminMockApi').then((m) => m.systemAdminMockApi),
);
