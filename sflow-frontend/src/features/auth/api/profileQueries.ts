/**
 * Hook dữ liệu của trang Hồ sơ cá nhân: đọc hồ sơ, lưu trường được phép sửa, tải và xoá ảnh đại diện. Đổi ảnh xong thì nạp
 * lại phiên để khung ứng dụng lấy ảnh mới.
 */
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import { refreshSession } from '@/lib/store/sessionActions';

import type { MyProfileInput } from '../types/profile';

import { profileApi } from './profileApi';

/** Hồ sơ của người đang đăng nhập. */
export function useMyProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => profileApi.getProfile(),
    meta: { errorMode: 'inline' },
  });
}

/** Lưu điện thoại, giới tính, ngày sinh; lỗi trả về để biểu mẫu hiện dưới ô. */
export function useUpdateMyProfile() {
  return useAppMutation({
    mutationFn: (input: MyProfileInput) => profileApi.updateProfile(input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.profile],
    errorMode: 'inline',
  });
}

/** Tải ảnh đại diện; lỗi trả về để trang hiện câu báo cạnh ô ảnh. */
export function useUploadAvatar() {
  return useAppMutation({
    mutationFn: (file: File) => profileApi.uploadAvatar(file),
    successCode: 'MSG-01',
    invalidate: [queryKeys.profile],
    errorMode: 'inline',
    onSuccess: () => refreshSession(),
  });
}

/** Xoá ảnh đại diện. */
export function useDeleteAvatar() {
  return useAppMutation({
    mutationFn: () => profileApi.deleteAvatar(),
    successCode: 'MSG-01',
    invalidate: [queryKeys.profile],
    onSuccess: () => refreshSession(),
  });
}
