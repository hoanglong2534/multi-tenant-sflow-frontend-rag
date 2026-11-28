/**
 * Cổng dịch vụ phiên đăng nhập: lấy danh tính + tập quyền, đăng xuất, đổi ngôn ngữ, xác nhận thông báo quyền riêng tư.
 * Đặt ở lib/ vì khung trang, bộ chặn tuyến và đổi ngôn ngữ là phần dùng chung, không được import từ feature.
 */
import type { Scope, Language } from '@/types/enums';
import type { PlatformMeResponse, TenantMeResponse } from '@/types/session';

import { selectAdapter } from './selectAdapter';
import { sessionHttpApi } from './sessionHttpApi';

/** Các thao tác của cổng phiên. */
export interface SessionApi {
  /** Lấy thông tin quản trị viên nền tảng đang đăng nhập. */
  getPlatformMe(): Promise<PlatformMeResponse>;
  /** Lấy danh tính và tập quyền của người dùng doanh nghiệp — gọi sau đăng nhập, sau mỗi lần tải lại trang, và khi gặp 403 bất ngờ. */
  getTenantMe(): Promise<TenantMeResponse>;
  /** Báo máy chủ đăng xuất — chỉ để ghi nhật ký; mã đăng nhập cũ vẫn hợp lệ tới hết hạn 8 giờ. */
  logout(scope: Scope): Promise<void>;
  /** Lưu ngôn ngữ giao diện của người dùng doanh nghiệp; ngôn ngữ của quản trị viên nền tảng chỉ lưu ở trình duyệt. */
  updateLanguage(language: Language): Promise<void>;
  /** Ghi nhận người dùng đã đọc thông báo xử lý dữ liệu cá nhân (một lần, ở lần đăng nhập đầu). */
  acknowledgePrivacyNotice(): Promise<void>;
}

/** Cổng phiên đang dùng — HTTP hay mock tuỳ chế độ chạy. */
export const sessionApi = selectAdapter<SessionApi>(sessionHttpApi, () =>
  import('@/testing/mocks/sessionMockApi').then((m) => m.sessionMockApi),
);
