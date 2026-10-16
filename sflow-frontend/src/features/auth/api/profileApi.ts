/**
 * Cổng hồ sơ cá nhân: xem hồ sơ của chính mình, sửa điện thoại, giới tính, ngày sinh, tải và xoá ảnh đại diện. Đổi ngôn ngữ
 * đi đường riêng của phiên (`lib/i18n/languageSync`) để áp ngay. Trang không gọi trực tiếp: đi qua hook ở profileQueries.ts.
 */
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { MyProfile, MyProfileInput } from '../types/profile';

import { profileHttpApi } from './profileHttpApi';

/** Các thao tác với hồ sơ cá nhân. */
export interface ProfileApi {
  /** Hồ sơ của người đang đăng nhập. */
  getProfile(): Promise<MyProfile>;
  /** Sửa các trường được phép; họ tên, thư, đơn vị, chức danh gửi lên bị bỏ qua. */
  updateProfile(input: MyProfileInput): Promise<MyProfile>;
  /** Tải ảnh đại diện mới; sai đuôi, quá dung lượng hoặc ảnh quá nhỏ → lỗi. */
  uploadAvatar(file: File): Promise<{ avatarUrl: string }>;
  /** Xoá ảnh đại diện — quay về chữ cái đầu của họ tên. */
  deleteAvatar(): Promise<void>;
}

/** Cổng hồ sơ cá nhân — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const profileApi = selectAdapter<ProfileApi>(profileHttpApi, () =>
  import('@/testing/mocks/profileMockApi').then((m) => m.profileMockApi),
);
