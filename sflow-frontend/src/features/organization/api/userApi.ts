/**
 * Cổng nhân viên: danh sách và xuất danh sách, hồ sơ, tạo, sửa, khoá và mở khoá, gỡ khoá tạm, đặt lại mật khẩu, xoá mềm,
 * gán vai trò (một người và hàng loạt), xuất và ẩn danh dữ liệu cá nhân.
 */
import type { DownloadedFile } from '@/lib/api/download';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type {
  AnonymizeInput,
  BulkRoleInput,
  PersonalData,
  ResetPasswordInput,
  UserCreateResult,
  UserInput,
  UserPage,
  UserProfile,
  UserQuery,
  UserStatusInput,
} from '../types/user';

import { userHttpApi } from './userHttpApi';

/** Các thao tác với nhân viên. */
export interface UserApi {
  /** Một trang nhân viên kèm hạn mức số người dùng; người đã xoá không bao giờ có trong danh sách. */
  listUsers(query: UserQuery): Promise<UserPage>;
  /** Xuất danh sách nhân viên đúng bộ lọc đang hiện. */
  exportUsers(query: UserQuery): Promise<DownloadedFile>;
  /** Hồ sơ đầy đủ một nhân viên. */
  getUser(id: number): Promise<UserProfile>;
  /** Tạo tài khoản; hết hạn mức hoặc trùng tên đăng nhập, thư → lỗi. Thư lỗi thì tài khoản vẫn được tạo. */
  createUser(input: UserInput): Promise<UserCreateResult>;
  /** Sửa hồ sơ; tên đăng nhập gửi lên bị bỏ qua. */
  updateUser(id: number, input: UserInput): Promise<UserProfile>;
  /** Khoá hoặc mở khoá tài khoản. */
  changeStatus(id: number, input: UserStatusInput): Promise<void>;
  /** Gỡ khoá tạm do nhập sai mật khẩu. */
  unlockLogin(id: number): Promise<void>;
  /**
   * Đặt lại mật khẩu cho nhân viên.
   * @returns `mailSent` = `false` khi dịch vụ thư lỗi — mật khẩu mới vẫn có hiệu lực.
   */
  resetPassword(id: number, input: ResetPasswordInput): Promise<{ mailSent: boolean }>;
  /** Xoá mềm nhân viên kèm lý do. */
  deleteUser(id: number, reason: string): Promise<void>;
  /** Ghi lại toàn bộ vai trò của một người. */
  assignRoles(id: number, roleIds: number[]): Promise<void>;
  /** Gán vai trò hàng loạt — cả lô một giao dịch: một người vi phạm thì không ai đổi. */
  assignRolesBulk(input: BulkRoleInput): Promise<{ updated: number }>;
  /** Xuất dữ liệu cá nhân dạng bảng tính. */
  exportPersonalDataFile(id: number): Promise<DownloadedFile>;
  /** Lấy dữ liệu cá nhân dạng có cấu trúc để trình duyệt tự dựng PDF. */
  getPersonalData(id: number): Promise<PersonalData>;
  /** Ẩn danh dữ liệu cá nhân tại chỗ — không hoàn tác được. */
  anonymizeUser(id: number, input: AnonymizeInput): Promise<void>;
}

/** Cổng nhân viên — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const userApi = selectAdapter<UserApi>(userHttpApi, () => import('@/testing/mocks/userMockApi').then((m) => m.userMockApi));
