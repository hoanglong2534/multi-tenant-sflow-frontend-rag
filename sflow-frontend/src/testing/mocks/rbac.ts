/**
 * Phân quyền động của "máy chủ mock": tính quyền hiệu lực của một người từ các vai trò đang giữ (hợp các tập quyền, bỏ
 * trùng), nhận ra người giữ vai trò hệ thống Quản trị doanh nghiệp, và chặn thao tác làm doanh nghiệp mất quản trị viên
 * cuối cùng. Mọi bộ mock tra quyền qua đây — tập quyền đọc từ vùng dữ liệu ở mỗi lời gọi, không từ mã đăng nhập.
 */
import type { PermissionCode } from '@/config/permissions';
import type { EndpointCode } from '@/lib/api/envelope';

import type { MockRole, MockUser, TenantDb } from './model';
import { fail } from './mockServer';

/** Các vai trò người dùng đang giữ, theo thứ tự trong bảng vai trò; bỏ qua khoá vai trò không còn tồn tại. */
export function rolesOf(db: TenantDb, user: MockUser): MockRole[] {
  return db.roles.filter((role) => user.roleIds.includes(role.id));
}

/** Quyền hiệu lực của người dùng: hợp tập quyền của mọi vai trò đang giữ, bỏ trùng. */
export function permissionsOf(db: TenantDb, user: MockUser): PermissionCode[] {
  const codes = rolesOf(db, user).flatMap((role) => role.permissionCodes);
  return [...new Set(codes)];
}

/** Khoá của vai trò hệ thống Quản trị doanh nghiệp; `null` khi vùng dữ liệu hỏng không có vai trò này. */
export function systemRoleId(db: TenantDb): number | null {
  return db.roles.find((role) => role.isSystem)?.id ?? null;
}

/** `true` khi người dùng đang giữ vai trò hệ thống Quản trị doanh nghiệp. */
export function isTenantAdmin(db: TenantDb, user: MockUser): boolean {
  const adminRoleId = systemRoleId(db);
  return adminRoleId !== null && user.roleIds.includes(adminRoleId);
}

/** Người còn trong danh sách nhân viên (chưa xoá mềm, chưa ẩn danh). */
export function isListed(user: MockUser): boolean {
  return user.deletedAt === null;
}

/** Khoá những người đang hoạt động và giữ vai trò hệ thống. */
export function activeAdminIds(db: TenantDb): number[] {
  return db.users.filter((user) => user.status === 'ACTIVE' && isListed(user) && isTenantAdmin(db, user)).map((user) => user.id);
}

/**
 * Chặn thao tác làm doanh nghiệp không còn quản trị viên nào đang hoạt động: đếm lại quản trị viên trên KẾT QUẢ sau thao
 * tác. Nếu sau thao tác không còn ai → 422 kèm tên người cuối cùng đang giữ vai trò.
 * @param remainingAdminIds khoá những người vẫn là quản trị viên đang hoạt động sau thao tác.
 */
export function assertAdminRemains(endpoint: EndpointCode, db: TenantDb, remainingAdminIds: number[]): void {
  if (remainingAdminIds.length > 0) return;
  const lastAdmin = db.users.find((user) => activeAdminIds(db).includes(user.id));
  fail(endpoint, 422, 'MSG-81', { params: { hoTen: lastAdmin?.fullName ?? '' } });
}
