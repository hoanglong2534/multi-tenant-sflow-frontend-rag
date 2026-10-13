/**
 * Hợp đồng dữ liệu MOD-04 Auth — viết tay từ 07 §9 (chưa có openapi.yaml; 07 là nguồn chân lý, 07 §1.13).
 * Tên trường camelCase đúng như JSON của API (07 §1.6).
 */
import type { Language } from '@/types/enums';

/** EP-04-01, EP-04-09 — `username` 3–50 `^[a-zA-Z0-9._-]+$`, `password` 8–100 */
export interface LoginRequest {
  username: string;
  password: string;
}

/** EP-04-01 — mã thông báo KHÔNG có claim `tenant` */
export interface PlatformLoginResponse {
  token: string;
  expiresAt: string;
  user: { id: number; username: string; fullName: string; scope: 'PLATFORM' };
}

/** EP-04-09 — mã thông báo `{ sub, tenant, iat, exp }`, không kèm tập quyền (CH-13) */
export interface TenantLoginResponse {
  token: string;
  expiresAt: string;
  mustChangePassword: boolean;
  privacyNoticeRequired: boolean;
  user: { id: number; username: string; fullName: string; language: Language };
}

/** EP-04-08 — nhận diện màn đăng nhập. KHÔNG có trạng thái tenant (BR-11) */
export interface LoginBrandingResponse {
  tenantCode: string;
  displayName: string;
  logoUrl: string | null;
  primaryColor: string | null;
  defaultLanguage: Language;
}

/** EP-04-03, EP-04-11 — luôn trả MSG-20, kể cả địa chỉ không tồn tại (FR-16 kịch bản 4) */
export interface ForgotPasswordRequest {
  email: string;
}

/** EP-04-04, EP-04-12 */
export interface VerifyResetTokenRequest {
  token: string;
}

export interface VerifyResetTokenResponse {
  valid: boolean;
  expiresAt: string;
}

/** EP-04-05, EP-04-13 */
export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
  confirmPassword: string;
}

/** EP-04-06, EP-04-14 */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

/** Thao tác trước đăng nhập nhắm tới phạm vi nào — quyết định gọi nhóm /api/admin/auth hay /api/t/{code}/auth */
export type AuthTarget = { scope: 'PLATFORM' } | { scope: 'TENANT'; tenantCode: string };
