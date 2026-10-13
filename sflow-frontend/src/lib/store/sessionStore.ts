/**
 * KHO PHIÊN — Zustand, không Redux (ADR-07, 04 §5.3, 11 §10.7).
 * Giữ: người dùng · phạm vi · mã tenant · TẬP QUYỀN NHẬN TỪ API · mô-đun bật · nhận diện · ngôn ngữ.
 * KHÔNG giữ dữ liệu nghiệp vụ (thuộc TanStack Query) và KHÔNG gọi API — việc đó ở sessionActions.ts.
 * Không lưu xuống trình duyệt: tải lại trang thì nạp lại tập quyền từ EP-04-15 (07 EP-04-15).
 */
import { create } from 'zustand';

import type { ModuleFlags } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import { DEFAULT_LANGUAGE } from '@/lib/i18n/i18n';
import type { Branding } from '@/lib/theme/tenantTheme';
import type { Language, Scope } from '@/types/enums';
import type { PlatformMeResponse, TenantMeResponse } from '@/types/session';

/** unknown — đang kiểm phiên lúc mở trang; anonymous — chưa đăng nhập; authenticated — đã nạp xong tập quyền */
export type SessionStatus = 'unknown' | 'anonymous' | 'authenticated';

export interface SessionUser {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface SessionState {
  status: SessionStatus;
  scope: Scope | null;
  tenantCode: string | null;
  user: SessionUser | null;
  permissions: readonly PermissionCode[];
  isTenantAdmin: boolean;
  managedDepartmentIds: readonly number[];
  modules: ModuleFlags | null;
  /** Nhận diện của PHIÊN (EP-04-15); null = mặc định nền tảng */
  branding: Branding | null;
  /**
   * Nhận diện của tenant trên MÀN ĐĂNG NHẬP đang mở (EP-04-08) — ưu tiên hơn `branding` khi khác null.
   * Tách riêng để mở trang đăng nhập tenant B lúc đang có phiên A không làm bẩn nhận diện của phiên A.
   */
  loginBranding: Branding | null;
  language: Language;
  mustChangePassword: boolean;
  privacyNoticeRequired: boolean;
}

interface SessionSetters {
  setPlatformSession(me: PlatformMeResponse): void;
  setTenantSession(me: TenantMeResponse): void;
  setLoginBranding(branding: Branding | null): void;
  setLanguage(language: Language): void;
  markAnonymous(): void;
  reset(): void;
}

const initialState: SessionState = {
  status: 'unknown',
  scope: null,
  tenantCode: null,
  user: null,
  permissions: [],
  isTenantAdmin: false,
  managedDepartmentIds: [],
  modules: null,
  branding: null,
  loginBranding: null,
  language: DEFAULT_LANGUAGE,
  mustChangePassword: false,
  privacyNoticeRequired: false,
};

export const useSessionStore = create<SessionState & SessionSetters>()((set) => ({
  ...initialState,

  setPlatformSession: (me) =>
    set({
      status: 'authenticated',
      scope: 'PLATFORM',
      tenantCode: null,
      user: { id: me.id, username: me.username, fullName: me.fullName, avatarUrl: null },
      permissions: [],
      isTenantAdmin: false,
      managedDepartmentIds: [],
      modules: null,
      branding: null,
      mustChangePassword: me.mustChangePassword,
      privacyNoticeRequired: false,
    }),

  setTenantSession: (me) =>
    set({
      status: 'authenticated',
      scope: 'TENANT',
      tenantCode: me.tenant.code,
      user: { id: me.user.id, username: me.user.username, fullName: me.user.fullName, avatarUrl: me.user.avatarUrl },
      permissions: me.permissions,
      isTenantAdmin: me.isTenantAdmin,
      managedDepartmentIds: me.managedDepartmentIds,
      modules: me.modules,
      branding: { displayName: me.tenant.displayName, logoUrl: me.tenant.logoUrl, primaryColor: me.tenant.primaryColor },
      language: me.user.language,
      mustChangePassword: me.mustChangePassword,
      privacyNoticeRequired: me.privacyNoticeRequired,
    }),

  setLoginBranding: (loginBranding) => set({ loginBranding }),
  setLanguage: (language) => set({ language }),
  markAnonymous: () => set({ ...initialState, status: 'anonymous', language: useSessionStore.getState().language }),
  // Giữ ngôn ngữ đang chọn để màn đăng nhập sau khi đăng xuất không đột ngột đổi tiếng
  reset: () => set({ ...initialState, language: useSessionStore.getState().language }),
}));
