/**
 * Kho phiên (Zustand): người dùng · phạm vi · mã doanh nghiệp · tập quyền nhận từ API · mô-đun bật · nhận diện · ngôn ngữ.
 * KHÔNG giữ dữ liệu nghiệp vụ (thuộc TanStack Query) và KHÔNG gọi API — việc đó ở sessionActions.ts.
 * Không lưu xuống trình duyệt: tải lại trang thì nạp lại tập quyền từ máy chủ.
 */
import { create } from 'zustand';

import type { ModuleFlags } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import { DEFAULT_LANGUAGE } from '@/lib/i18n/i18n';
import type { Branding } from '@/lib/theme/tenantTheme';
import type { Language, Scope } from '@/types/enums';
import type { ActingFor, PlatformMeResponse, TenantMeResponse } from '@/types/session';

/** unknown — đang kiểm phiên lúc mở trang; anonymous — chưa đăng nhập; authenticated — đã nạp xong tập quyền */
export type SessionStatus = 'unknown' | 'anonymous' | 'authenticated';

/** Người dùng đang đăng nhập. */
export interface SessionUser {
  /** Khoá người dùng. */
  id: number;
  /** Tên đăng nhập. */
  username: string;
  /** Họ tên hiển thị. */
  fullName: string;
  /** Địa chỉ ảnh đại diện; `null` khi chưa có. */
  avatarUrl: string | null;
}

/** Toàn bộ trạng thái phiên. */
export interface SessionState {
  /** `unknown` lúc đang khôi phục, `anonymous` khi chưa đăng nhập, `authenticated` khi đã đăng nhập. */
  status: SessionStatus;
  /** Phạm vi nền tảng hay doanh nghiệp; `null` khi chưa đăng nhập. */
  scope: Scope | null;
  /** Mã doanh nghiệp của phiên; `null` ở phạm vi nền tảng. */
  tenantCode: string | null;
  /** Người dùng đang đăng nhập. */
  user: SessionUser | null;
  /** Mã quyền của người dùng, nhận từ máy chủ. */
  permissions: readonly PermissionCode[];
  /** `true` khi người dùng giữ vai trò quản trị doanh nghiệp. */
  isTenantAdmin: boolean;
  /** Các đơn vị người dùng đang làm quản lý. */
  managedDepartmentIds: readonly number[];
  /** Uỷ quyền người khác giao cho người dùng đang có hiệu lực hôm nay. */
  actingFor: readonly ActingFor[];
  /** Mô-đun đang bật theo gói dịch vụ; `null` ở phạm vi nền tảng. */
  modules: ModuleFlags | null;
  /** Nhận diện (logo, màu) của doanh nghiệp trong phiên; `null` = mặc định nền tảng. */
  branding: Branding | null;
  /**
   * Nhận diện của doanh nghiệp trên MÀN ĐĂNG NHẬP đang mở — ưu tiên hơn `branding` khi khác `null`.
   * Tách riêng để mở trang đăng nhập doanh nghiệp B lúc đang có phiên A không làm bẩn nhận diện của phiên A.
   */
  loginBranding: Branding | null;
  /** Ngôn ngữ giao diện. */
  language: Language;
  /** `true` khi phải đổi mật khẩu trước khi dùng tiếp. */
  mustChangePassword: boolean;
  /** `true` khi phải xác nhận thông báo xử lý dữ liệu cá nhân trước khi dùng tiếp. */
  privacyNoticeRequired: boolean;
}

/** Các hàm ghi kho phiên — chỉ `sessionActions.ts` gọi. */
interface SessionSetters {
  /** Ghi phiên của quản trị nền tảng sau khi nạp danh tính. */
  setPlatformSession(me: PlatformMeResponse): void;
  /** Ghi phiên của người dùng doanh nghiệp: danh tính, tập quyền, mô-đun, nhận diện. */
  setTenantSession(me: TenantMeResponse): void;
  /** Ghi nhận diện doanh nghiệp cho màn đăng nhập (trước khi có phiên). */
  setLoginBranding(branding: Branding | null): void;
  /** Ghi ngôn ngữ giao diện đang áp. */
  setLanguage(language: Language): void;
  /** Đánh dấu đã kiểm xong và không có phiên — trang cần đăng nhập sẽ chuyển về đăng nhập. */
  markAnonymous(): void;
  /** Xoá sạch kho phiên về trạng thái ban đầu. */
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
  actingFor: [],
  modules: null,
  branding: null,
  loginBranding: null,
  language: DEFAULT_LANGUAGE,
  mustChangePassword: false,
  privacyNoticeRequired: false,
};

/** Hook đọc và ghi kho phiên. Chỉ sessionActions.ts gọi các hàm ghi. */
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
      actingFor: [],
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
      actingFor: me.actingFor,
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
