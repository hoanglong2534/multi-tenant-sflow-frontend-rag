/**
 * CỔNG dịch vụ xác thực (MOD-04) — chỉ SCR-01 → SCR-05 dùng.
 * Trang không gọi trực tiếp: đi qua hook ở authQueries.ts (kế hoạch base §2.2).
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

export interface AuthApi {
  /** EP-04-01 */
  loginPlatform(body: LoginRequest): Promise<PlatformLoginResponse>;
  /** EP-04-09 — nơi duy nhất mã tenant đi từ đường dẫn vào ngữ cảnh (07 §9.3) */
  loginTenant(tenantCode: string, body: LoginRequest): Promise<TenantLoginResponse>;
  /** EP-04-03 / EP-04-11 — luôn thành công với MSG-20 (FR-16 kịch bản 4) */
  requestPasswordReset(target: AuthTarget, body: ForgotPasswordRequest): Promise<void>;
  /** EP-04-04 / EP-04-12 */
  verifyResetToken(target: AuthTarget, body: VerifyResetTokenRequest): Promise<VerifyResetTokenResponse>;
  /** EP-04-05 / EP-04-13 */
  resetPassword(target: AuthTarget, body: ResetPasswordRequest): Promise<void>;
  /** EP-04-06 / EP-04-14 — gồm biến thể ép đổi lần đầu */
  changePassword(scope: Scope, body: ChangePasswordRequest): Promise<void>;
}

export const authApi = selectAdapter<AuthApi>(authHttpApi, () =>
  import('@/testing/mocks/authMockApi').then((m) => m.authMockApi),
);
