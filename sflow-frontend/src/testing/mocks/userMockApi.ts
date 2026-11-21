/**
 * Bộ điều hợp MOCK của nhân viên — cùng hành vi máy chủ thật: kiểm hạn mức số người dùng trước khi tạo · tên đăng nhập và thư
 * duy nhất trong doanh nghiệp · thư lỗi thì tài khoản vẫn được tạo · khoá có hiệu lực ngay ở lời gọi kế tiếp · doanh nghiệp
 * luôn còn ít nhất một quản trị viên đang hoạt động · không tự gỡ vai trò quản trị của chính mình · không xoá, không ẩn danh
 * trưởng đơn vị · xoá là xoá mềm, ẩn danh thay dữ liệu cá nhân tại chỗ và không chạm vào nhật ký.
 * Địa chỉ thư có chữ `loimail` giả lập dịch vụ thư lỗi.
 */
import type { UserApi } from '@/features/organization/api/userApi';
import type { PersonalData, UserInput, UserProfile, UserRow } from '@/features/organization/types/user';
import type { EndpointCode } from '@/lib/api/envelope';

import { recordAudit } from './audit';
import { toXlsxFile } from './xlsx';
import { getDb, saveDb } from './db';
import { ticketStatsOf } from './engine/ticketCounts';
import { requirePermission } from './guard';
import { removeAvatar, resolveAvatarUrl } from './imageStore';
import { generatePassword, isStrongPassword, sendMail } from './mail';
import type { MockUser, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { branchOf } from './orgTree';
import { matchesQuery, normalizeText, paginate, sortRows } from './query';
import { activeAdminIds, assertAdminRemains, isListed, isTenantAdmin, permissionsOf, rolesOf, systemRoleId } from './rbac';
import { tenantSession } from './tenantContext';
import {
  assertSeatsAvailable,
  createAccount,
  emailTaken,
  failFields,
  invalidUserFields,
  normalizeEmail,
  userQuotaOf,
  usernameTaken,
} from './userRules';

const REASON_MIN = 5;
const REASON_MAX = 500;
const PASSWORD_MAX = 100;
/** Miền thư dành riêng không bao giờ nhận thư — địa chỉ thay thế khi ẩn danh, vì cột thư bắt buộc và duy nhất. */
const ANONYMIZED_EMAIL_DOMAIN = 'invalid';

/** Tìm người còn trong danh sách nhân viên theo khoá; không có hoặc đã xoá → 404. */
function findUser(endpoint: EndpointCode, db: TenantDb, id: number): MockUser {
  const found = db.users.find((candidate) => candidate.id === id && isListed(candidate));
  if (!found) fail(endpoint, 404, 'MSG-32');
  return found;
}

/**
 * Tìm người theo khoá, kể cả người đã xoá mềm hoặc ẩn danh — chỉ để xem hồ sơ (chỉ đọc), vì đơn và nhật ký cũ vẫn trỏ tới.
 * Không có → 404.
 */
function findAnyUser(endpoint: EndpointCode, db: TenantDb, id: number): MockUser {
  const found = db.users.find((candidate) => candidate.id === id);
  if (!found) fail(endpoint, 404, 'MSG-32');
  return found;
}

/** Mốc khoá tạm còn hiệu lực dạng ISO; `null` khi không bị khoá tạm. */
function activeLockedUntil(user: MockUser): string | null {
  return user.lockedUntil !== null && user.lockedUntil > Date.now() ? new Date(user.lockedUntil).toISOString() : null;
}

/** Đổi người dùng thành một dòng của bảng nhân viên. */
function toUserRow(tenantCode: string, db: TenantDb, user: MockUser): UserRow {
  const department = db.departments.find((candidate) => candidate.id === user.departmentId);
  const position = db.positions.find((candidate) => candidate.id === user.positionId);
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    avatarUrl: resolveAvatarUrl(tenantCode, user.id, user.avatarUrl),
    department: department ? { id: department.id, deptName: department.name, isManager: department.managerId === user.id } : null,
    position: position ? { id: position.id, positionName: position.name, rankLevel: position.rankLevel } : null,
    roles: rolesOf(db, user).map((role) => ({ id: role.id, roleName: role.name })),
    status: user.status,
    lockedUntil: activeLockedUntil(user),
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

/** Đổi người dùng thành hồ sơ đầy đủ. Thống kê đơn luôn 0 cho tới khi có đơn từ. */
function toProfile(tenantCode: string, db: TenantDb, user: MockUser): UserProfile {
  const row = toUserRow(tenantCode, db, user);
  const managedDepartments = db.departments
    .filter((department) => department.managerId === user.id)
    .map((department) => ({
      id: department.id,
      deptName: department.name,
      memberCount: db.users.filter((member) => member.departmentId === department.id && isListed(member)).length,
    }));
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    gender: user.gender,
    dob: user.dob,
    avatarUrl: row.avatarUrl,
    department: row.department ? { id: row.department.id, deptName: row.department.deptName } : null,
    position: row.position,
    language: user.language,
    mustChangePassword: user.mustChangePassword,
    status: user.status,
    lockedUntil: row.lockedUntil,
    roles: row.roles,
    effectivePermissions: permissionsOf(db, user),
    managedDepartments,
    ticketStats: ticketStatsOf(db, user.id),
  };
}

/** Bộ lọc của bảng nhân viên — dùng chung cho xem và xuất. */
interface UserFilter {
  /** Từ khoá tìm theo họ tên, tên đăng nhập, thư. */
  q?: string;
  /** Các đơn vị cần lọc. */
  departmentId?: number[];
  /** Các chức danh cần lọc. */
  positionId?: number[];
  /** Các vai trò cần lọc. */
  roleId?: number[];
  /** Các trạng thái tài khoản cần lọc. */
  status?: MockUser['status'][];
}

/** Người khớp bộ lọc; đơn vị được chọn gồm cả đơn vị con; mặc định chỉ người đang hoạt động. */
function filterUsers(db: TenantDb, filter: UserFilter): MockUser[] {
  const statuses = filter.status?.length ? filter.status : ['ACTIVE'];
  let departmentIds: number[] | null = null;
  if (filter.departmentId?.length) {
    const roots = db.departments.filter((department) => filter.departmentId?.includes(department.id));
    departmentIds = roots.flatMap((root) => branchOf(db, root)).map((department) => department.id);
  }
  return db.users.filter((user) => {
    if (!isListed(user) || !statuses.includes(user.status)) return false;
    if (departmentIds && (user.departmentId === null || !departmentIds.includes(user.departmentId))) return false;
    if (filter.positionId?.length && (user.positionId === null || !filter.positionId.includes(user.positionId))) return false;
    if (filter.roleId?.length && !filter.roleId.some((roleId) => user.roleIds.includes(roleId))) return false;
    return matchesQuery(filter.q, user.fullName, user.username, user.email);
  });
}

/**
 * Cách sắp bảng nhân viên. Tài liệu API chỉ có họ tên, tên đăng nhập, lần đăng nhập — sắp theo đơn vị, chức danh, trạng
 * thái, ngày tạo do giao diện tự thêm theo trang Danh sách nhân viên, đang chờ duyệt (EP-05-22).
 */
const SORT_GETTERS = {
  // Họ tên so theo dạng bỏ dấu — gần đúng thứ tự chữ cái tiếng Việt
  fullName: (row: UserRow) => normalizeText(row.fullName),
  username: (row: UserRow) => row.username,
  lastLoginAt: (row: UserRow) => row.lastLoginAt,
  department: (row: UserRow) => (row.department ? normalizeText(row.department.deptName) : null),
  position: (row: UserRow) => row.position?.rankLevel ?? null,
  status: (row: UserRow) => row.status,
  createdAt: (row: UserRow) => row.createdAt,
};

/** Kiểm lý do bắt buộc 5–500 ký tự; sai → 400 trỏ ô lý do. Trả lý do đã cắt khoảng trắng. */
function requireReason(endpoint: EndpointCode, reason: string | null | undefined): string {
  const trimmed = reason?.trim() ?? '';
  if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) failFields(endpoint, ['reason']);
  return trimmed;
}

/** Chặn thao tác loại một người khỏi danh sách quản trị viên đang hoạt động nếu đó là quản trị viên cuối cùng. */
function assertNotLastAdmin(endpoint: EndpointCode, db: TenantDb, user: MockUser): void {
  const remaining = activeAdminIds(db).filter((adminId) => adminId !== user.id);
  if (isTenantAdmin(db, user) && user.status === 'ACTIVE') {
    assertAdminRemains(endpoint, db, remaining);
  }
}

/** Chặn xoá hoặc ẩn danh người đang làm trưởng ít nhất một đơn vị → 422 nêu tên các đơn vị. */
function assertNotManager(endpoint: EndpointCode, db: TenantDb, user: MockUser): void {
  const managed = db.departments.filter((department) => department.managerId === user.id);
  if (managed.length === 0) return;
  const names = managed.map((department) => department.name).join(', ');
  fail(endpoint, 422, 'MSG-83', { params: { hoTen: user.fullName, danhSach: names } });
}

/** Tên các vai trò theo danh sách khoá, nối bằng dấu phẩy — dùng trong nội dung nhật ký. */
function roleNames(db: TenantDb, roleIds: number[]): string {
  const names = db.roles.filter((role) => roleIds.includes(role.id)).map((role) => role.name);
  return names.length > 0 ? names.join(', ') : '(không có vai trò)';
}

/**
 * Kiểm hai quy tắc giữ quản trị viên trên KẾT QUẢ sau khi gán: không tự gỡ vai trò quản trị của chính mình, và doanh
 * nghiệp còn ít nhất một quản trị viên đang hoạt động.
 * @param nextRoles vai trò sau khi gán của từng người bị đổi.
 */
function assertRoleChangeAllowed(endpoint: EndpointCode, db: TenantDb, caller: MockUser, nextRoles: Map<number, number[]>): void {
  const adminRoleId = systemRoleId(db);
  if (adminRoleId === null) return;
  const callerNext = nextRoles.get(caller.id);
  if (callerNext && caller.roleIds.includes(adminRoleId) && !callerNext.includes(adminRoleId)) {
    fail(endpoint, 422, 'MSG-82');
  }
  const remaining = db.users
    .filter((user) => user.status === 'ACTIVE' && isListed(user))
    .filter((user) => (nextRoles.get(user.id) ?? user.roleIds).includes(adminRoleId))
    .map((user) => user.id);
  assertAdminRemains(endpoint, db, remaining);
}

/** Áp vai trò mới cho từng người và ghi nhật ký đổi vai trò trước → sau. */
function applyRoles(db: TenantDb, caller: MockUser, nextRoles: Map<number, number[]>): void {
  for (const [userId, roleIds] of nextRoles) {
    const target = db.users.find((user) => user.id === userId);
    if (!target) continue;
    const before = roleNames(db, target.roleIds);
    target.roleIds = roleIds;
    recordAudit(db, {
      actorUserId: caller.id,
      action: 'ROLE_CHANGE',
      target: { type: 'USER', id: String(target.id), label: target.fullName },
      detail: `${target.fullName}: ${before} → ${roleNames(db, roleIds)}`,
    });
  }
}

/** Khoá vai trò hợp lệ, bỏ trùng; có khoá không tồn tại → 400. */
function validRoleIds(endpoint: EndpointCode, db: TenantDb, roleIds: number[] | undefined): number[] {
  const unique = [...new Set(roleIds ?? [])];
  if (!unique.every((roleId) => db.roles.some((role) => role.id === roleId))) failFields(endpoint, ['roleIds']);
  return unique;
}

/** Các đơn một người đã gửi — mã đơn, tên mẫu đơn, lúc gửi — cho bản xuất dữ liệu cá nhân. */
function personalTickets(db: TenantDb, userId: number): PersonalData['tickets'] {
  return db.tickets
    .filter((ticket) => ticket.creatorUserId === userId && ticket.ticketCode !== null && ticket.submittedAt !== null)
    .map((ticket) => ({
      ticketCode: ticket.ticketCode ?? '',
      title: db.formTemplates.find((form) => form.id === ticket.formId)?.formName ?? '',
      submittedAt: ticket.submittedAt ?? '',
    }));
}

/** Dữ liệu cá nhân dạng có cấu trúc của một người, kèm các đơn người đó đã gửi. */
function personalDataOf(db: TenantDb, user: MockUser): PersonalData {
  const department = db.departments.find((candidate) => candidate.id === user.departmentId);
  const position = db.positions.find((candidate) => candidate.id === user.positionId);
  return {
    identity: { username: user.username, fullName: user.fullName, gender: user.gender, dob: user.dob },
    contact: { email: user.email, phone: user.phone },
    organization: { departmentName: department?.name ?? null, positionName: position?.name ?? null },
    roles: rolesOf(db, user).map((role) => role.name),
    tickets: personalTickets(db, user.id),
    processedStepCount: ticketStatsOf(db, user.id).processed,
    exportedAt: new Date().toISOString(),
  };
}

/** Ghi nhật ký xuất dữ liệu cá nhân — ai xuất dữ liệu của ai. */
function recordPersonalDataExport(db: TenantDb, caller: MockUser, user: MockUser, format: string): void {
  recordAudit(db, {
    actorUserId: caller.id,
    action: 'USER_EXPORT_DATA',
    target: { type: 'USER', id: String(user.id), label: user.fullName },
    detail: `Xuất dữ liệu cá nhân dạng ${format}`,
  });
}

/** Bộ điều hợp mock của cổng nhân viên. */
export const userMockApi: UserApi = {
  async listUsers({ q, departmentId, positionId, roleId, status, ...page }) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-22');
    requirePermission('EP-05-22', db, user, 'USER_VIEW');
    const rows = filterUsers(db, { q, departmentId, positionId, roleId, status }).map((member) => toUserRow(tenant.code, db, member));
    const result = paginate('EP-05-22', rows, page, SORT_GETTERS, 'fullName,asc');
    return { ...result, quota: userQuotaOf(tenant, db) };
  },

  async exportUsers({ q, departmentId, positionId, roleId, status, sort }) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-23');
    requirePermission('EP-05-23', db, user, 'USER_VIEW');
    const rows = filterUsers(db, { q, departmentId, positionId, roleId, status }).map((member) => toUserRow(tenant.code, db, member));
    // Xuất hết mọi dòng khớp, không cắt trang
    const { sorted: allRows } = sortRows('EP-05-23', rows, sort, SORT_GETTERS, 'fullName,asc');
    const header = ['Họ và tên', 'Tên đăng nhập', 'Thư điện tử', 'Đơn vị', 'Chức danh', 'Vai trò', 'Trạng thái', 'Lần đăng nhập gần nhất'];
    const cells = allRows.map((row) => [
      row.fullName,
      row.username,
      row.email,
      row.department?.deptName ?? null,
      row.position?.positionName ?? null,
      row.roles.map((role) => role.roleName).join(', '),
      row.status,
      row.lastLoginAt,
    ]);
    return toXlsxFile([{ name: 'Nhân viên', header, rows: cells }], 'nhan-vien.xlsx');
  },

  async getUser(id) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-24');
    requirePermission('EP-05-24', db, user, 'USER_VIEW');
    return toProfile(tenant.code, db, findAnyUser('EP-05-24', db, id));
  },

  async createUser(input) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-25');
    requirePermission('EP-05-25', db, user, 'USER_CREATE');
    // Hạn mức kiểm trước tiên, trước cả kiểm từng ô
    assertSeatsAvailable('EP-05-25', tenant, db, 1);
    const bad = invalidUserFields(db, input, true);
    if (bad.length > 0) failFields('EP-05-25', bad);
    if (usernameTaken(db, input.username)) {
      fail('EP-05-25', 400, 'MSG-61', { params: { giaTri: input.username.trim() }, fields: [{ key: 'username', message: '' }] });
    }
    if (emailTaken(db, input.email)) {
      fail('EP-05-25', 400, 'MSG-61', { params: { giaTri: normalizeEmail(input.email) }, fields: [{ key: 'email', message: '' }] });
    }
    const { user: created, mailSent } = createAccount(tenant, db, input, { sendAccountMail: true });
    recordAudit(db, {
      actorUserId: user.id,
      action: 'USER_CREATE',
      target: { type: 'USER', id: String(created.id), label: created.fullName },
      detail: `Tạo tài khoản ${created.username} · vai trò ${roleNames(db, created.roleIds)}`,
    });
    saveDb();
    return { id: created.id, username: created.username, mailSent };
  },

  async updateUser(id, input: UserInput) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-26');
    requirePermission('EP-05-26', db, user, 'USER_EDIT');
    const target = findUser('EP-05-26', db, id);
    const bad = invalidUserFields(db, input, false);
    if (bad.length > 0) failFields('EP-05-26', bad);
    if (emailTaken(db, input.email, target.id)) {
      fail('EP-05-26', 400, 'MSG-61', { params: { giaTri: normalizeEmail(input.email) }, fields: [{ key: 'email', message: '' }] });
    }
    // Tên đăng nhập không sửa được; đổi đơn vị, chức danh không tự đổi vai trò
    target.email = normalizeEmail(input.email);
    target.fullName = input.fullName.trim();
    target.phone = input.phone?.trim() || null;
    target.gender = input.gender;
    target.dob = input.dob;
    target.departmentId = input.departmentId;
    target.positionId = input.positionId;
    target.language = input.language;
    target.mustChangePassword = input.mustChangePassword;
    saveDb();
    return toProfile(tenant.code, db, target);
  },

  async changeStatus(id, { targetStatus, reason }) {
    await delay();
    const { db, user } = tenantSession('EP-05-27');
    requirePermission('EP-05-27', db, user, 'USER_LOCK');
    const target = findUser('EP-05-27', db, id);
    const isLocking = targetStatus === 'LOCKED';
    const isValidMove = isLocking ? target.status === 'ACTIVE' : target.status === 'LOCKED' && targetStatus === 'ACTIVE';
    if (!isValidMove) failFields('EP-05-27', ['targetStatus']);
    const cleanReason = isLocking ? requireReason('EP-05-27', reason) : reason?.trim() || null;
    if (isLocking) assertNotLastAdmin('EP-05-27', db, target);
    const before = target.status;
    target.status = targetStatus;
    const reasonPart = cleanReason ? ` · Lý do: ${cleanReason}` : '';
    recordAudit(db, {
      actorUserId: user.id,
      action: 'USER_LOCK',
      target: { type: 'USER', id: String(target.id), label: target.fullName },
      detail: `Trạng thái: ${before} → ${targetStatus}${reasonPart}`,
    });
    saveDb();
  },

  async unlockLogin(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-28');
    requirePermission('EP-05-28', db, user, 'USER_LOCK');
    const target = findUser('EP-05-28', db, id);
    target.lockedUntil = null;
    target.failedAttempts = 0;
    recordAudit(db, {
      actorUserId: user.id,
      action: 'USER_LOCK',
      target: { type: 'USER', id: String(target.id), label: target.fullName },
      detail: 'Gỡ khoá tạm do nhập sai mật khẩu',
    });
    saveDb();
  },

  async resetPassword(id, { mode, newPassword, mustChangePassword }) {
    await delay();
    const { db, user } = tenantSession('EP-05-29');
    requirePermission('EP-05-29', db, user, 'USER_RESET_PASSWORD');
    const target = findUser('EP-05-29', db, id);
    let password: string;
    if (mode === 'SPECIFIC') {
      const candidate = newPassword ?? '';
      if (!isStrongPassword(candidate) || candidate.length > PASSWORD_MAX) {
        fail('EP-05-29', 400, 'MSG-25', { fields: [{ key: 'newPassword', message: '' }] });
      }
      password = candidate;
    } else {
      password = generatePassword();
    }
    target.password = password;
    target.mustChangePassword = mustChangePassword;
    target.failedAttempts = 0;
    target.lockedUntil = null;
    recordAudit(db, {
      actorUserId: user.id,
      action: 'USER_RESET_PASSWORD',
      target: { type: 'USER', id: String(target.id), label: target.fullName },
      detail: mode === 'SPECIFIC' ? 'Đặt mật khẩu cụ thể' : 'Sinh mật khẩu ngẫu nhiên, gửi thư',
    });
    const mailSent = sendMail(getDb().master, { template: 'MAIL-07', to: target.email, subject: 'Mật khẩu của bạn đã được đặt lại' });
    saveDb();
    return { mailSent };
  },

  async deleteUser(id, reason) {
    await delay();
    const { db, user } = tenantSession('EP-05-30');
    requirePermission('EP-05-30', db, user, 'USER_EDIT');
    const target = findUser('EP-05-30', db, id);
    const cleanReason = requireReason('EP-05-30', reason);
    assertNotLastAdmin('EP-05-30', db, target);
    assertNotManager('EP-05-30', db, target);
    target.status = 'INACTIVE';
    target.deletedAt = new Date().toISOString();
    // Tài liệu CSDL không có loại thao tác riêng cho xoá mềm — ghi dưới loại khoá tài khoản kèm nội dung (EP-05-30)
    recordAudit(db, {
      actorUserId: user.id,
      action: 'USER_LOCK',
      target: { type: 'USER', id: String(target.id), label: target.fullName },
      detail: `Xoá nhân viên (nghỉ việc) · Lý do: ${cleanReason}`,
    });
    saveDb();
  },

  async assignRoles(id, roleIds) {
    await delay();
    const { db, user } = tenantSession('EP-05-31');
    requirePermission('EP-05-31', db, user, 'ROLE_EDIT');
    const target = findUser('EP-05-31', db, id);
    const nextRoles = new Map([[target.id, validRoleIds('EP-05-31', db, roleIds)]]);
    assertRoleChangeAllowed('EP-05-31', db, user, nextRoles);
    applyRoles(db, user, nextRoles);
    saveDb();
  },

  async assignRolesBulk({ userIds, roleIds, mode }) {
    await delay();
    const { db, user } = tenantSession('EP-05-32');
    requirePermission('EP-05-32', db, user, 'ROLE_EDIT');
    const chosenRoles = validRoleIds('EP-05-32', db, roleIds);
    const targets = [...new Set(userIds)].map((userId) => findUser('EP-05-32', db, userId));
    const nextRoles = new Map<number, number[]>();
    for (const target of targets) {
      const next = mode === 'ADD' ? [...new Set([...target.roleIds, ...chosenRoles])] : chosenRoles;
      nextRoles.set(target.id, next);
    }
    // Cả lô một giao dịch: kiểm hết trước, một người vi phạm thì không ai đổi
    assertRoleChangeAllowed('EP-05-32', db, user, nextRoles);
    applyRoles(db, user, nextRoles);
    saveDb();
    return { updated: targets.length };
  },

  async exportPersonalDataFile(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-33');
    requirePermission('EP-05-33', db, user, 'USER_EDIT');
    const target = findUser('EP-05-33', db, id);
    const data = personalDataOf(db, target);
    recordPersonalDataExport(db, user, target, 'bảng tính');
    saveDb();
    const cells: (string | number | null)[][] = [
      ['Thông tin định danh', 'Tên đăng nhập', data.identity.username],
      ['Thông tin định danh', 'Họ và tên', data.identity.fullName],
      ['Thông tin định danh', 'Giới tính', data.identity.gender],
      ['Thông tin định danh', 'Ngày sinh', data.identity.dob],
      ['Thông tin liên hệ', 'Thư điện tử', data.contact.email],
      ['Thông tin liên hệ', 'Điện thoại', data.contact.phone],
      ['Đơn vị và chức danh', 'Đơn vị', data.organization.departmentName],
      ['Đơn vị và chức danh', 'Chức danh', data.organization.positionName],
      ['Vai trò được gán', 'Vai trò', data.roles.join(', ')],
      ['Đơn đã gửi', 'Số đơn', data.tickets.length],
      ['Bước đã xử lý', 'Số bước', data.processedStepCount],
    ];
    return toXlsxFile([{ name: 'Dữ liệu cá nhân', header: ['Nhóm', 'Trường', 'Giá trị'], rows: cells }], `du-lieu-ca-nhan-${target.username}.xlsx`);
  },

  async getPersonalData(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-33');
    requirePermission('EP-05-33', db, user, 'USER_EDIT');
    const target = findUser('EP-05-33', db, id);
    recordPersonalDataExport(db, user, target, 'PDF');
    saveDb();
    return personalDataOf(db, target);
  },

  async anonymizeUser(id, { confirmFullName, reason }) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-34');
    requirePermission('EP-05-34', db, user, 'USER_EDIT');
    const target = findUser('EP-05-34', db, id);
    if (confirmFullName !== target.fullName) failFields('EP-05-34', ['confirmFullName']);
    const cleanReason = requireReason('EP-05-34', reason);
    assertNotLastAdmin('EP-05-34', db, target);
    assertNotManager('EP-05-34', db, target);
    // Thay dữ liệu cá nhân tại chỗ; mọi dòng nhật ký vẫn trỏ đúng khoá người dùng nên tên hiển thị đổi theo
    target.fullName = `Người dùng đã xoá #${target.id}`;
    target.email = `deleted-${target.id}@${ANONYMIZED_EMAIL_DOMAIN}`;
    target.phone = null;
    target.dob = null;
    target.gender = null;
    target.avatarUrl = null;
    removeAvatar(tenant.code, target.id);
    target.status = 'INACTIVE';
    target.deletedAt = new Date().toISOString();
    // Câu hỏi gửi trợ lý có thể chứa thông tin cá nhân — xoá mọi phiên hỏi đáp của người này như máy chủ thật
    const sessionIds = new Set(db.chatSessions.filter((chat) => chat.userId === target.id).map((chat) => chat.id));
    db.chatSessions = db.chatSessions.filter((chat) => !sessionIds.has(chat.id));
    db.chatMessages = db.chatMessages.filter((message) => !sessionIds.has(message.sessionId));
    recordAudit(db, {
      actorUserId: user.id,
      action: 'USER_ANONYMIZE',
      target: { type: 'USER', id: String(target.id), label: target.fullName },
      detail: `Ẩn danh dữ liệu cá nhân · Lý do: ${cleanReason}`,
    });
    saveDb();
  },
};
