/**
 * Cổng dịch vụ xác thực: đăng nhập, quên mật khẩu, đặt lại và đổi mật khẩu — chỉ các màn đăng nhập, mật khẩu dùng.
 * Trang không gọi trực tiếp: đi qua hook ở authQueries.ts.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';
import type { Scope } from '@/types/enums';

import type {
  AuthTarget,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  PlatformLoginResponse,
  ResetPasswordRequest,
  TenantLoginResponse,
  VerifyResetTokenRequest,
  VerifyResetTokenResponse,
} from '../types/auth';

import { authHttpApi } from './authHttpApi';

/** Các thao tác của cổng xác thực. */
export interface AuthApi {
  /** Đăng nhập khu quản trị nền tảng. */
  loginPlatform(body: LoginRequest): Promise<PlatformLoginResponse>;
  /** Đăng nhập khu doanh nghiệp — nơi duy nhất mã doanh nghiệp đi từ đường dẫn vào máy chủ. */
  loginTenant(tenantCode: string, body: LoginRequest): Promise<TenantLoginResponse>;
  /** Gửi thư đặt lại mật khẩu — luôn báo "nếu địa chỉ có trong hệ thống thì đã gửi", để không lộ địa chỉ nào tồn tại. */
  requestPasswordReset(target: AuthTarget, body: ForgotPasswordRequest): Promise<void>;
  /** Kiểm liên kết đặt lại mật khẩu còn dùng được không. */
  verifyResetToken(target: AuthTarget, body: VerifyResetTokenRequest): Promise<VerifyResetTokenResponse>;
  /** Đặt mật khẩu mới bằng liên kết đặt lại. */
  resetPassword(target: AuthTarget, body: ResetPasswordRequest): Promise<void>;
  /** Đổi mật khẩu khi đã đăng nhập — gồm cả đổi bắt buộc ở lần đăng nhập đầu. */
  changePassword(scope: Scope, body: ChangePasswordRequest): Promise<void>;
}

/** Cổng xác thực đang dùng — HTTP hay mock tuỳ chế độ chạy. */
export const authApi = selectAdapter<AuthApi>(authHttpApi, () =>
  import('@/testing/mocks/authMockApi').then((m) => m.authMockApi),
);
