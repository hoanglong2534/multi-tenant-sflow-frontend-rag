/**
 * Hợp đồng dữ liệu của PHIÊN — viết tay từ 07 §9.2, §9.4 (chưa có openapi.yaml).
 * Dùng chung vì khung SCR-08, bộ chặn tuyến và đổi ngôn ngữ đều là phần dùng chung (11 §1.3).
 */
import type { ModuleFlags } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';

import type { Language } from './enums';

/** EP-04-07 `GET /api/admin/me` */
export interface PlatformMeResponse {
  id: number;
  username: string;
  fullName: string;
  email: string;
  scope: 'PLATFORM';
  mustChangePassword: boolean;
}

/** Khối `tenant` của EP-04-15 — nhận diện sau đăng nhập (FR-27) */
export interface TenantBrandingInfo {
  code: string;
  displayName: string;
  logoUrl: string | null;
  primaryColor: string | null;
}

/** EP-04-15 `GET /api/t/me` — danh tính, TẬP QUYỀN, mô-đun, nhận diện. Mã thông báo không mang quyền (CH-13). */
export interface TenantMeResponse {
  user: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string | null;
    language: Language;
    departmentId: number | null;
    positionId: number | null;
  };
  tenant: TenantBrandingInfo;
  permissions: PermissionCode[];
  /** Chỉ để hiện mục Hoá đơn (SCR-66) và SCR-28 — hai chỗ duy nhất kiểm theo vai trò (07 §1.6) */
  isTenantAdmin: boolean;
  managedDepartmentIds: number[];
  modules: ModuleFlags;
  mustChangePassword: boolean;
  /** `users.privacy_notice_ack_at` rỗng → phải hiện màn chặn thông báo xử lý dữ liệu cá nhân (NFR-47) */
  privacyNoticeRequired: boolean;
}

/** EP-04-20 `PUT /api/t/profile/language` */
export interface UpdateLanguageRequest {
  language: Language;
}
