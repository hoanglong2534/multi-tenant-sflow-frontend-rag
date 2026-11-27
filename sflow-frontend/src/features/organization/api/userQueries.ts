/**
 * Hook dữ liệu của các trang nhân viên: bảng nhân viên, hồ sơ, tạo, sửa, khoá, đặt lại mật khẩu, xoá, gán vai trò, dữ liệu cá
 * nhân, nhập hàng loạt. Gán vai trò xong thì nạp lại phiên — người gán có thể vừa tự đổi quyền của mình.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import { refreshSession } from '@/lib/store/sessionActions';

import type { AnonymizeInput, BulkRoleInput, ResetPasswordInput, UserInput, UserQuery, UserStatusInput } from '../types/user';

import { userApi, type UserApi } from './userApi';
import { userImportApi } from './userImportApi';

/** Mọi thay đổi nhân viên làm mới cả nhóm cơ cấu: số nhân viên đơn vị, số người giữ chức danh và vai trò. */
const ORGANIZATION_KEYS = [queryKeys.organization.all];

/** Một trang bảng nhân viên kèm hạn mức số người dùng. */
export function useUsers(query: UserQuery) {
  return useQuery({
    queryKey: queryKeys.organization.users(query),
    queryFn: () => userApi.listUsers(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/**
 * Hồ sơ đầy đủ một nhân viên.
 * @param id `null` ở chế độ tạo mới — không nạp.
 */
export function useUser(id: number | null) {
  return useQuery({
    queryKey: queryKeys.organization.user(id ?? 0),
    queryFn: () => userApi.getUser(id ?? 0),
    enabled: id !== null,
    meta: { errorMode: 'inline' },
  });
}

/** Tạo tài khoản; lỗi trả về để biểu mẫu tự hiện dưới ô. Không báo thành công ở đây — trang báo theo kết quả gửi thư. */
export function useCreateUser() {
  return useAppMutation({
    mutationFn: (input: UserInput) => userApi.createUser(input),
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Sửa hồ sơ nhân viên. */
export function useUpdateUser() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: UserInput }) => userApi.updateUser(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Khoá hoặc mở khoá tài khoản; lỗi trả về để popup tự hiện. */
export function useChangeUserStatus() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: UserStatusInput }) => userApi.changeStatus(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Gỡ khoá tạm do nhập sai mật khẩu. */
export function useUnlockLogin() {
  return useAppMutation({
    mutationFn: (id: number) => userApi.unlockLogin(id),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
  });
}

/** Đặt lại mật khẩu cho nhân viên; trang tự báo theo kết quả gửi thư. */
export function useResetUserPassword() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: ResetPasswordInput }) => userApi.resetPassword(id, input),
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Xoá mềm nhân viên. */
export function useDeleteUser() {
  return useAppMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => userApi.deleteUser(id, reason),
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Ghi lại toàn bộ vai trò của một người; xong thì nạp lại phiên của chính mình. */
export function useAssignRoles() {
  return useAppMutation({
    mutationFn: ({ id, roleIds }: { id: number; roleIds: number[] }) => userApi.assignRoles(id, roleIds),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
    onSuccess: () => refreshSession(),
  });
}

/** Gán vai trò hàng loạt; xong thì nạp lại phiên của chính mình. */
export function useAssignRolesBulk() {
  return useAppMutation({
    mutationFn: (input: BulkRoleInput) => userApi.assignRolesBulk(input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
    onSuccess: () => refreshSession(),
  });
}

/** Xuất dữ liệu cá nhân dạng bảng tính; lỗi trả về để popup hiện tại chỗ. */
export function useExportPersonalDataFile() {
  return useAppMutation({
    mutationFn: (id: number) => userApi.exportPersonalDataFile(id),
    errorMode: 'inline',
  });
}

/** Lấy dữ liệu cá nhân dạng có cấu trúc để dựng PDF; lỗi trả về để popup hiện tại chỗ. */
export function useFetchPersonalData() {
  return useAppMutation({
    mutationFn: (id: number) => userApi.getPersonalData(id),
    errorMode: 'inline',
  });
}

/** Ẩn danh dữ liệu cá nhân. */
export function useAnonymizeUser() {
  return useAppMutation({
    mutationFn: ({ id, input }: { id: number; input: AnonymizeInput }) => userApi.anonymizeUser(id, input),
    successCode: 'MSG-01',
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Tải tệp mẫu nhập nhân viên theo danh mục hiện tại; lỗi do bộ xử lý chung báo. */
export function useDownloadImportTemplate() {
  return useAppMutation({
    mutationFn: () => userImportApi.downloadTemplate(),
  });
}

/** Đọc và kiểm tệp nhập — chưa ghi gì; lỗi trả về để trang hiện tại chỗ. */
export function usePreviewImport() {
  return useAppMutation({
    mutationFn: (file: File) => userImportApi.previewImport(file),
    errorMode: 'inline',
  });
}

/** Xác nhận nhập hàng loạt; lỗi trả về để trang hiện tại chỗ. */
export function useConfirmImport() {
  return useAppMutation({
    mutationFn: ({ file, sendMail }: { file: File; sendMail: boolean }) => userImportApi.confirmImport(file, sendMail),
    invalidate: ORGANIZATION_KEYS,
    errorMode: 'inline',
  });
}

/** Xuất ra tệp theo đúng bộ lọc đang xem — nút Xuất của trang gọi hàm này. */
export const exportUsers: UserApi['exportUsers'] = (...args) => userApi.exportUsers(...args);
