/**
 * Hook truy vấn và thao tác ghi của feature auth — CHỖ DUY NHẤT trang gọi tới cổng authApi, tenantBrandingApi.
 * Mọi thao tác ở đây hiển thị lỗi TẠI CHỖ trên màn (`errorMode: 'inline'`), vì 02 SCR-01 → 05 quy định vùng lỗi riêng.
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

/** EP-04-08 — nhận diện màn đăng nhập */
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

/** EP-04-04 / EP-04-12 — kiểm mã đặt lại TRƯỚC khi người dùng gõ mật khẩu (07 §9.2) */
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

/** EP-04-01 / EP-04-09 */
export function useLoginMutation(target: AuthTarget, onSuccess: (response: PlatformLoginResponse | TenantLoginResponse) => Promise<void>) {
  return useAppMutation({
    mutationFn: (body: LoginRequest) =>
      target.scope === 'PLATFORM' ? authApi.loginPlatform(body) : authApi.loginTenant(target.tenantCode, body),
    errorMode: 'inline',
    onSuccess,
  });
}

/** EP-04-03 / EP-04-11 */
export function useForgotPasswordMutation(target: AuthTarget) {
  return useAppMutation({
    mutationFn: (body: ForgotPasswordRequest) => authApi.requestPasswordReset(target, body),
    errorMode: 'inline',
  });
}

/** EP-04-05 / EP-04-13 */
export function useResetPasswordMutation(target: AuthTarget) {
  return useAppMutation({
    mutationFn: (body: ResetPasswordRequest) => authApi.resetPassword(target, body),
    errorMode: 'inline',
  });
}

/** EP-04-21 — ghi nhận đã đọc thông báo xử lý dữ liệu cá nhân (NFR-47) */
export function useAcknowledgePrivacyMutation(onSuccess: () => Promise<void>) {
  return useAppMutation({
    mutationFn: () => sessionApi.acknowledgePrivacyNotice(),
    errorMode: 'inline',
    onSuccess,
  });
}

/** EP-04-06 / EP-04-14 */
export function useChangePasswordMutation(scope: Scope, onSuccess: () => Promise<void>) {
  return useAppMutation({
    mutationFn: (body: ChangePasswordRequest) => authApi.changePassword(scope, body),
    errorMode: 'inline',
    successCode: 'MSG-24',
    onSuccess,
  });
}
