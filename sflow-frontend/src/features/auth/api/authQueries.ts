/**
 * Hook truy vấn và thao tác ghi của feature auth — CHỖ DUY NHẤT trang gọi tới cổng authApi, tenantBrandingApi.
 * Mọi thao tác ở đây hiển thị lỗi TẠI CHỖ trên màn (`errorMode: 'inline'`), vì các màn đăng nhập, mật khẩu có vùng báo lỗi riêng.
 */
import { useQuery } from '@tanstack/react-query';

import { sessionApi } from '@/lib/api/sessionApi';
import { useAppMutation } from '@/lib/query/useAppMutation';
import { queryKeys } from '@/lib/query/queryKeys';
import type { Scope } from '@/types/enums';

import type {
  AuthTarget,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  PlatformLoginResponse,
  ResetPasswordRequest,
  TenantLoginResponse,
} from '../types/auth';

import { authApi } from './authApi';
import { tenantBrandingApi } from './tenantBrandingApi';

/** Lấy nhận diện (logo, tên, màu) cho màn đăng nhập của một doanh nghiệp. */
export function useLoginBranding(tenantCode: string | null) {
  return useQuery({
    queryKey: queryKeys.auth.loginBranding(tenantCode ?? ''),
    queryFn: () => tenantBrandingApi.getLoginBranding(tenantCode ?? ''),
    enabled: tenantCode !== null,
    retry: false,
    staleTime: 5 * 60_000,
    meta: { errorMode: 'inline' },
  });
}

/** Kiểm liên kết đặt lại mật khẩu TRƯỚC khi người dùng gõ mật khẩu mới. */
export function useVerifyResetToken(target: AuthTarget, token: string) {
  const tenantCode = target.scope === 'TENANT' ? target.tenantCode : null;
  return useQuery({
    queryKey: queryKeys.auth.resetToken(target.scope, tenantCode, token),
    queryFn: () => authApi.verifyResetToken(target, { token }),
    retry: false,
    staleTime: Infinity,
    meta: { errorMode: 'inline' },
  });
}

/** Thao tác đăng nhập (nền tảng hoặc doanh nghiệp). */
export function useLoginMutation(target: AuthTarget, onSuccess: (response: PlatformLoginResponse | TenantLoginResponse) => Promise<void>) {
  return useAppMutation({
    mutationFn: (body: LoginRequest) =>
      target.scope === 'PLATFORM' ? authApi.loginPlatform(body) : authApi.loginTenant(target.tenantCode, body),
    errorMode: 'inline',
    onSuccess,
  });
}

/** Thao tác gửi thư đặt lại mật khẩu. */
export function useForgotPasswordMutation(target: AuthTarget) {
  return useAppMutation({
    mutationFn: (body: ForgotPasswordRequest) => authApi.requestPasswordReset(target, body),
    errorMode: 'inline',
  });
}

/** Thao tác đặt mật khẩu mới bằng liên kết đặt lại. */
export function useResetPasswordMutation(target: AuthTarget) {
  return useAppMutation({
    mutationFn: (body: ResetPasswordRequest) => authApi.resetPassword(target, body),
    errorMode: 'inline',
  });
}

/** Thao tác ghi nhận người dùng đã đọc thông báo xử lý dữ liệu cá nhân. */
export function useAcknowledgePrivacyMutation(onSuccess: () => Promise<void>) {
  return useAppMutation({
    mutationFn: () => sessionApi.acknowledgePrivacyNotice(),
    errorMode: 'inline',
    onSuccess,
  });
}

/** Thao tác đổi mật khẩu khi đã đăng nhập. */
export function useChangePasswordMutation(scope: Scope, onSuccess: () => Promise<void>) {
  return useAppMutation({
    mutationFn: (body: ChangePasswordRequest) => authApi.changePassword(scope, body),
    errorMode: 'inline',
    successCode: 'MSG-24',
    onSuccess,
  });
}
