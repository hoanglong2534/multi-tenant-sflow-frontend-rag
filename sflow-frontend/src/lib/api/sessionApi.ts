/**
 * CỔNG dịch vụ PHIÊN (MOD-04): danh tính + tập quyền, đăng xuất, đổi ngôn ngữ, xác nhận quyền riêng tư.
 * Đặt ở lib/ vì khung SCR-08, bộ chặn tuyến và đổi ngôn ngữ là phần dùng chung, không được import feature (11 §1.3);
 * 11 §7.1 đã có tiền lệ `lib/i18n/languageSync.ts` gọi API.
 */
import type { Scope, Language } from '@/types/enums';
import type { PlatformMeResponse, TenantMeResponse } from '@/types/session';

import { selectAdapter } from './selectAdapter';
import { sessionHttpApi } from './sessionHttpApi';

export interface SessionApi {
  /** EP-04-07 */
  getPlatformMe(): Promise<PlatformMeResponse>;
  /** EP-04-15 — gọi sau đăng nhập, sau mỗi lần tải lại trang, và khi gặp 403 bất ngờ */
  getTenantMe(): Promise<TenantMeResponse>;
  /** EP-04-02 / EP-04-10 — chỉ để ghi nhật ký; mã thông báo cũ vẫn hợp lệ tới hết 8 giờ (04 §6.1.2) */
  logout(scope: Scope): Promise<void>;
  /** EP-04-20 — chỉ phạm vi tenant; ngôn ngữ của System Admin chỉ lưu ở trình duyệt (07 EP-04-07) */
  updateLanguage(language: Language): Promise<void>;
  /** EP-04-21 — ghi `users.privacy_notice_ack_at` một lần (NFR-47) */
  acknowledgePrivacyNotice(): Promise<void>;
}

export const sessionApi = selectAdapter<SessionApi>(sessionHttpApi, () =>
  import('@/testing/mocks/sessionMockApi').then((m) => m.sessionMockApi),
);
