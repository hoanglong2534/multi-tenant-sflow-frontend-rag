/**
 * Bộ điều hợp MOCK của vai trò và danh mục quyền — cùng hành vi máy chủ thật: doanh nghiệp tự tạo vai trò từ tổ hợp quyền
 * cố định, không tạo được quyền mới · mã vai trò duy nhất, khoá sau khi lưu · vai trò hệ thống không sửa, không xoá được ·
 * không xoá vai trò còn người giữ · sửa tập quyền có hiệu lực ngay vì quyền được tra lại ở mỗi lời gọi.
 */
import type { RoleApi } from '@/features/organization/api/roleApi';
import type { PermissionGroupData, RoleDetail, RoleInput, RoleRow } from '@/features/organization/types/rbac';
import { isPermissionCode, PERMISSION_GROUPS, type PermissionCode } from '@/config/permissions';
import type { EndpointCode } from '@/lib/api/envelope';
import { i18n } from '@/lib/i18n/i18n';

import { recordAudit } from './audit';
import { saveDb } from './db';
import { requirePermission } from './guard';
import type { MockRole, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { matchesQuery, paginate } from './query';
import { isListed } from './rbac';
import { tenantSession } from './tenantContext';

const CODE_PATTERN = /^[A-Z0-9_]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

/** Báo lỗi một ô của biểu mẫu → 400. */
function failField(endpoint: EndpointCode, key: string): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
}

/** Những người còn trong danh sách nhân viên đang giữ vai trò. */
function holdersOf(db: TenantDb, roleId: number) {
  return db.users.filter((user) => isListed(user) && user.roleIds.includes(roleId));
}

/** Đổi bản ghi vai trò thành dòng của bảng vai trò. */
function toRoleRow(db: TenantDb, role: MockRole): RoleRow {
  return {
    id: role.id,
    roleCode: role.code,
    roleName: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissionCount: role.permissionCodes.length,
    holderCount: holdersOf(db, role.id).length,
    createdAt: role.createdAt,
  };
}

/** Đổi bản ghi vai trò thành dữ liệu của trang cấu hình vai trò. */
function toRoleDetail(role: MockRole): RoleDetail {
  return {
    id: role.id,
    roleCode: role.code,
    roleName: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissionCodes: [...role.permissionCodes],
  };
}

/** Tìm vai trò theo khoá; không có → 404. */
function findRole(endpoint: EndpointCode, db: TenantDb, id: number): MockRole {
  const role = db.roles.find((candidate) => candidate.id === id);
  if (!role) fail(endpoint, 404, 'MSG-32');
  return role;
}

/** Kiểm tên, mô tả, tập quyền; trả bản đã cắt khoảng trắng và bỏ trùng quyền. Mã quyền lạ → 400. */
function validateCommon(endpoint: EndpointCode, input: RoleInput): Omit<RoleInput, 'roleCode'> {
  const roleName = input.roleName?.trim() ?? '';
  const description = input.description?.trim() || null;
  if (roleName.length < NAME_MIN || roleName.length > NAME_MAX) failField(endpoint, 'roleName');
  if (description && description.length > DESCRIPTION_MAX) failField(endpoint, 'description');
  const codes = input.permissionCodes ?? [];
  if (!codes.every(isPermissionCode)) failField(endpoint, 'permissionCodes');
  return { roleName, description, permissionCodes: [...new Set(codes)] };
}

/** Câu nội dung nhật ký đổi tập quyền: số quyền trước → sau, kèm tên quyền thêm và bớt. */
function permissionChangeDetail(before: PermissionCode[], after: PermissionCode[]): string {
  const added = after.filter((code) => !before.includes(code));
  const removed = before.filter((code) => !after.includes(code));
  const parts = [`Quyền: ${before.length} quyền → ${after.length} quyền`];
  if (added.length > 0) parts.push(`thêm ${added.join(', ')}`);
  if (removed.length > 0) parts.push(`bớt ${removed.join(', ')}`);
  return parts.join(' · ');
}

/** Danh mục quyền gom nhóm, tên quyền theo ngôn ngữ giao diện đang dùng (như máy chủ đọc `Accept-Language`). */
function permissionCatalog(): PermissionGroupData[] {
  return PERMISSION_GROUPS.map((group) => ({
    group: group.key,
    permissions: group.codes.map((code) => ({ code, name: i18n.t(`common:permission.${code}`), description: null })),
  }));
}

/** Bộ điều hợp mock của cổng vai trò. */
export const roleMockApi: RoleApi = {
  async listRoles({ q, ...page }) {
    await delay();
    const { db, user } = tenantSession('EP-05-16');
    // Trang chức danh cần danh sách vai trò để chọn vai trò mặc định, nên người sửa chức danh cũng được đọc
    requirePermission('EP-05-16', db, user, 'ROLE_VIEW', 'ROLE_EDIT', 'POSITION_EDIT');
    const rows = db.roles.filter((role) => matchesQuery(q, role.code, role.name)).map((role) => toRoleRow(db, role));
    const sortGetters = { roleName: (row: RoleRow) => row.roleName, createdAt: (row: RoleRow) => row.createdAt };
    return paginate('EP-05-16', rows, page, sortGetters, null);
  },

  async getRole(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-17');
    requirePermission('EP-05-17', db, user, 'ROLE_VIEW', 'ROLE_EDIT');
    return toRoleDetail(findRole('EP-05-17', db, id));
  },

  async createRole(input) {
    await delay();
    const { db, user } = tenantSession('EP-05-18');
    requirePermission('EP-05-18', db, user, 'ROLE_EDIT');
    const roleCode = input.roleCode?.trim() ?? '';
    const isValidCode = CODE_PATTERN.test(roleCode) && roleCode.length >= CODE_MIN && roleCode.length <= CODE_MAX;
    if (!isValidCode) failField('EP-05-18', 'roleCode');
    const clean = validateCommon('EP-05-18', input);
    if (db.roles.some((role) => role.code === roleCode)) {
      fail('EP-05-18', 400, 'MSG-61', { params: { giaTri: roleCode }, fields: [{ key: 'roleCode', message: '' }] });
    }
    db.seq.role += 1;
    // Không có đường nào tạo vai trò hệ thống thứ hai — `isSystem` luôn `false`
    const role: MockRole = {
      id: db.seq.role,
      code: roleCode,
      name: clean.roleName,
      description: clean.description,
      isSystem: false,
      permissionCodes: clean.permissionCodes,
      createdAt: new Date().toISOString(),
    };
    db.roles.push(role);
    recordAudit(db, {
      actorUserId: user.id,
      action: 'PERMISSION_CHANGE',
      target: { type: 'ROLE', id: String(role.id), label: role.name },
      detail: `Tạo vai trò ${role.code} · ${role.permissionCodes.length} quyền`,
    });
    saveDb();
    return toRoleDetail(role);
  },

  async updateRole(id, input) {
    await delay();
    const { db, user } = tenantSession('EP-05-19');
    requirePermission('EP-05-19', db, user, 'ROLE_EDIT');
    const role = findRole('EP-05-19', db, id);
    if (role.isSystem) fail('EP-05-19', 403, 'MSG-30');
    const clean = validateCommon('EP-05-19', input);
    const before = role.permissionCodes;
    role.name = clean.roleName;
    role.description = clean.description;
    role.permissionCodes = clean.permissionCodes;
    recordAudit(db, {
      actorUserId: user.id,
      action: 'PERMISSION_CHANGE',
      target: { type: 'ROLE', id: String(role.id), label: role.name },
      detail: permissionChangeDetail(before, role.permissionCodes),
    });
    saveDb();
    return toRoleDetail(role);
  },

  async deleteRole(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-20');
    requirePermission('EP-05-20', db, user, 'ROLE_EDIT');
    const role = findRole('EP-05-20', db, id);
    if (role.isSystem) fail('EP-05-20', 403, 'MSG-30');
    const holders = holdersOf(db, role.id);
    if (holders.length > 0) {
      const names = holders.map((holder) => holder.fullName).join(', ');
      fail('EP-05-20', 422, 'MSG-79', { params: { ten: role.name, n: holders.length, danhSachTen: names } });
    }
    db.roles = db.roles.filter((candidate) => candidate.id !== role.id);
    // Vai trò mặc định của chức danh trỏ tới vai trò đã xoá cũng bị gỡ theo, như khoá ngoại xoá dây chuyền
    for (const position of db.positions) {
      position.defaultRoleIds = position.defaultRoleIds.filter((roleId) => roleId !== role.id);
    }
    recordAudit(db, {
      actorUserId: user.id,
      action: 'PERMISSION_CHANGE',
      target: { type: 'ROLE', id: String(role.id), label: null },
      detail: `Xoá vai trò ${role.code}`,
    });
    saveDb();
  },

  async listPermissionGroups() {
    await delay();
    const { db, user } = tenantSession('EP-05-21');
    requirePermission('EP-05-21', db, user, 'ROLE_VIEW', 'ROLE_EDIT');
    return permissionCatalog();
  },
};
