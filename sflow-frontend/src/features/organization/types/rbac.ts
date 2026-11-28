/** Kiểu dữ liệu vai trò và danh mục quyền — dùng chung cho các trang vai trò, hồ sơ nhân viên và lớp gọi API. */
import type { PermissionCode } from '@/config/permissions';

import type { RoleOption } from './organization';

/** Một dòng của bảng vai trò. */
export interface RoleRow extends RoleOption {
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** Thời điểm tạo, chuỗi ISO 8601. */
  createdAt: string;
}

/** Một vai trò kèm tập mã quyền — dữ liệu của trang Cấu hình vai trò. */
export interface RoleDetail {
  /** Khoá vai trò. */
  id: number;
  /** Mã vai trò. */
  roleCode: string;
  /** Tên vai trò. */
  roleName: string;
  /** Mô tả; `null` khi bỏ trống. */
  description: string | null;
  /** `true` với vai trò hệ thống — chỉ xem, không sửa được. */
  isSystem: boolean;
  /** Tập mã quyền của vai trò. */
  permissionCodes: PermissionCode[];
}

/** Dữ liệu gửi lên khi tạo hoặc sửa vai trò; mã bị bỏ qua khi sửa. Không có trường nào đặt được vai trò hệ thống. */
export interface RoleInput {
  /** Mã vai trò 2–30 ký tự, chữ hoa, số, `_`. */
  roleCode: string;
  /** Tên vai trò 2–100 ký tự. */
  roleName: string;
  /** Mô tả, tối đa 500 ký tự; `null` khi bỏ trống. */
  description: string | null;
  /** Tập mã quyền — ghi lại toàn bộ mỗi lần lưu; rỗng vẫn hợp lệ. */
  permissionCodes: PermissionCode[];
}

/** Một quyền trong danh mục quyền cố định. */
export interface PermissionItem {
  /** Mã quyền, ví dụ `TICKET_APPROVE`. */
  code: PermissionCode;
  /** Tên nghiệp vụ theo ngôn ngữ giao diện. */
  name: string;
  /** Mô tả ngắn; `null` khi không có. */
  description: string | null;
}

/** Một nhóm quyền của danh mục, ví dụ nhóm Tổ chức. */
export interface PermissionGroupData {
  /** Khoá nhóm, ví dụ `organization`. */
  group: string;
  /** Các quyền trong nhóm, theo thứ tự cố định. */
  permissions: PermissionItem[];
}
