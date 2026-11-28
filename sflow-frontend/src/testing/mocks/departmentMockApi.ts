/**
 * Bộ điều hợp MOCK của đơn vị tổ chức — cùng hành vi máy chủ thật: mã đơn vị duy nhất, khoá sau khi lưu · đơn vị con phải
 * ở cấp liền sau cấp cha · không tạo vòng, kể cả gián tiếp · trưởng và phó là người đang hoạt động và khác nhau · không vượt
 * hạn mức số đơn vị của gói · không xoá đơn vị còn nhân viên hoặc đơn vị con. Kéo thả chuyển cả nhánh và đánh lại cấp.
 */
import type { DepartmentApi } from '@/features/organization/api/departmentApi';
import type { DepartmentInput, DepartmentRow } from '@/features/organization/types/organization';
import type { EndpointCode } from '@/lib/api/envelope';

import { recordAudit } from './audit';
import { saveDb } from './db';
import { requirePermission } from './guard';
import type { MockDepartment, MockUser, TenantDb } from './model';
import { delay, fail } from './mockServer';
import {
  assertNextLevel,
  assertNoCycle,
  branchOf,
  buildDepartmentTree,
  departmentById,
  levelById,
  levelOrderOf,
  toDepartmentRow,
} from './orgTree';
import { matchesQuery, paginate } from './query';
import { packageOf, tenantSession } from './tenantContext';

const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 150;
const DESCRIPTION_MAX = 500;

/** Báo lỗi một ô của biểu mẫu → 400. */
function failField(endpoint: EndpointCode, key: string): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
}

/** Người được chọn làm trưởng hoặc phó phải còn trong doanh nghiệp và đang hoạt động. */
function assertActivePerson(endpoint: EndpointCode, db: TenantDb, userId: number | null, key: string): void {
  if (userId === null) return;
  const person: MockUser | undefined = db.users.find((candidate) => candidate.id === userId);
  if (!person || person.status !== 'ACTIVE') failField(endpoint, key);
}

/** Kiểm các ô chung của thêm và sửa; trả bản đã cắt khoảng trắng. */
function validateCommon(endpoint: EndpointCode, db: TenantDb, input: DepartmentInput): DepartmentInput {
  const deptName = input.deptName?.trim() ?? '';
  const description = input.description?.trim() || null;
  if (deptName.length < NAME_MIN || deptName.length > NAME_MAX) failField(endpoint, 'deptName');
  if (description && description.length > DESCRIPTION_MAX) failField(endpoint, 'description');
  levelById(endpoint, db, input.levelId);
  assertActivePerson(endpoint, db, input.managerId, 'managerId');
  assertActivePerson(endpoint, db, input.deputyManagerId, 'deputyManagerId');
  const isSamePerson = input.managerId !== null && input.managerId === input.deputyManagerId;
  if (isSamePerson) failField(endpoint, 'deputyManagerId');
  return { ...input, deptName, description };
}

/** Chặn thêm đơn vị khi doanh nghiệp đã dùng hết hạn mức số đơn vị của gói → 429. */
function assertDepartmentQuota(endpoint: EndpointCode, db: TenantDb, tenant: Parameters<typeof packageOf>[0]): void {
  const pkg = packageOf(tenant);
  const limit = pkg.maxDepartments;
  if (limit !== null && db.departments.length >= limit) {
    fail(endpoint, 429, 'MSG-45', { params: { tenGoi: pkg.packageName, hanMuc: limit, hienTai: db.departments.length } });
  }
}

/**
 * Chuyển `department` (cả nhánh) sang cha mới ở cấp mới: kiểm vòng, kiểm cấp liền sau, rồi đánh lại cấp cho mọi đơn vị
 * trong nhánh — cùng dịch một số bậc như gốc nhánh. Nhánh nào vượt số cấp đang có thì từ chối cả thao tác.
 */
function relocateBranch(endpoint: EndpointCode, db: TenantDb, department: MockDepartment, parentId: number | null, levelId: number): void {
  assertNoCycle(endpoint, db, department.id, parentId);
  assertNextLevel(endpoint, db, parentId, levelId);
  const shift = levelById(endpoint, db, levelId).levelOrder - levelOrderOf(db, department);
  const branch = branchOf(db, department);
  const newLevelIds = new Map<number, number>();
  for (const member of branch) {
    const targetOrder = levelOrderOf(db, member) + shift;
    const targetLevel = db.orgLevels.find((level) => level.levelOrder === targetOrder);
    if (!targetLevel) {
      const deepest = db.orgLevels.reduce((max, level) => Math.max(max, level.levelOrder), 0);
      const lastLevel = db.orgLevels.find((level) => level.levelOrder === deepest);
      fail(endpoint, 422, 'MSG-76', { params: { tenCapCha: lastLevel?.name ?? '', tenCapCon: '—' } });
    }
    newLevelIds.set(member.id, targetLevel.id);
  }
  for (const member of branch) {
    member.levelId = newLevelIds.get(member.id) ?? member.levelId;
  }
  department.parentId = parentId;
}

/** Ghi một dòng nhật ký thay đổi cơ cấu tổ chức cho đơn vị. */
function auditDepartment(db: TenantDb, actorUserId: number, department: MockDepartment, detail: string, deleted = false): void {
  recordAudit(db, {
    actorUserId,
    action: 'ORG_CHANGE',
    target: { type: 'DEPARTMENT', id: String(department.id), label: deleted ? null : department.name },
    detail,
  });
}

/** Họ tên của người, dùng trong nội dung nhật ký. */
function nameOf(db: TenantDb, userId: number | null): string {
  if (userId === null) return '(chưa có)';
  return db.users.find((user) => user.id === userId)?.fullName ?? `#${userId}`;
}

/** Bộ điều hợp mock của cổng đơn vị tổ chức. */
export const departmentMockApi: DepartmentApi = {
  async getDepartmentTree() {
    await delay();
    const { db, user } = tenantSession('EP-05-07');
    requirePermission('EP-05-07', db, user, 'ORG_VIEW', 'ORG_EDIT');
    return buildDepartmentTree(db);
  },

  async listDepartments({ levelId, withoutManager, q, ...page }) {
    await delay();
    const { db, user } = tenantSession('EP-05-06');
    requirePermission('EP-05-06', db, user, 'ORG_VIEW', 'ORG_EDIT');
    const rows = db.departments
      .filter((department) => levelId === undefined || department.levelId === levelId)
      .filter((department) => !withoutManager || department.managerId === null)
      .filter((department) => matchesQuery(q, department.code, department.name))
      .map((department) => toDepartmentRow(db, department));
    const getters = {
      deptCode: (row: DepartmentRow) => row.deptCode,
      deptName: (row: DepartmentRow) => row.deptName,
      level: (row: DepartmentRow) => row.level.levelOrder,
      memberCount: (row: DepartmentRow) => row.memberCount,
    };
    return paginate('EP-05-06', rows, page, getters, 'level,asc');
  },

  async createDepartment(input) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-08');
    requirePermission('EP-05-08', db, user, 'ORG_EDIT');
    const deptCode = input.deptCode?.trim() ?? '';
    const isValidCode = deptCode.length >= CODE_MIN && deptCode.length <= CODE_MAX && CODE_PATTERN.test(deptCode);
    if (!isValidCode) failField('EP-05-08', 'deptCode');
    const clean = validateCommon('EP-05-08', db, input);
    assertDepartmentQuota('EP-05-08', db, tenant);
    if (db.departments.some((department) => department.code === deptCode)) {
      fail('EP-05-08', 400, 'MSG-61', { params: { giaTri: deptCode }, fields: [{ key: 'deptCode', message: '' }] });
    }
    if (clean.parentId !== null) departmentById('EP-05-08', db, clean.parentId);
    assertNextLevel('EP-05-08', db, clean.parentId, clean.levelId);

    db.seq.department += 1;
    const department: MockDepartment = {
      id: db.seq.department,
      code: deptCode,
      name: clean.deptName,
      description: clean.description,
      levelId: clean.levelId,
      parentId: clean.parentId,
      managerId: clean.managerId,
      deputyManagerId: clean.deputyManagerId,
    };
    db.departments.push(department);
    auditDepartment(db, user.id, department, `Thêm đơn vị ${department.code} — trưởng: ${nameOf(db, department.managerId)}`);
    saveDb();
    return toDepartmentRow(db, department);
  },

  async updateDepartment(id, input) {
    await delay();
    const { db, user } = tenantSession('EP-05-09');
    requirePermission('EP-05-09', db, user, 'ORG_EDIT');
    const department = departmentById('EP-05-09', db, id);
    const clean = validateCommon('EP-05-09', db, input);
    const isMoved = clean.parentId !== department.parentId || clean.levelId !== department.levelId;
    if (isMoved) {
      if (clean.parentId !== null) departmentById('EP-05-09', db, clean.parentId);
      relocateBranch('EP-05-09', db, department, clean.parentId, clean.levelId);
    }
    const managerBefore = department.managerId;
    department.name = clean.deptName;
    department.description = clean.description;
    // Đổi trưởng đơn vị không đổi các bước đã giao trước đó — chỉ ghi lại người mới cho lần phân công sau
    department.managerId = clean.managerId;
    department.deputyManagerId = clean.deputyManagerId;
    const managerNote =
      managerBefore === department.managerId ? '' : ` · trưởng: ${nameOf(db, managerBefore)} → ${nameOf(db, department.managerId)}`;
    auditDepartment(db, user.id, department, `Sửa đơn vị ${department.code}${managerNote}`);
    saveDb();
    return toDepartmentRow(db, department);
  },

  async moveDepartment(id, input) {
    await delay();
    const { db, user } = tenantSession('EP-05-10');
    requirePermission('EP-05-10', db, user, 'ORG_EDIT');
    const department = departmentById('EP-05-10', db, id);
    const newParent = departmentById('EP-05-10', db, input.parentId);
    const oldParentName = db.departments.find((candidate) => candidate.id === department.parentId)?.name ?? '—';
    relocateBranch('EP-05-10', db, department, newParent.id, input.levelId);
    auditDepartment(db, user.id, department, `Đơn vị cha: ${oldParentName} → ${newParent.name}`);
    saveDb();
    return toDepartmentRow(db, department);
  },

  async deleteDepartment(id) {
    await delay();
    const { db, user } = tenantSession('EP-05-11');
    requirePermission('EP-05-11', db, user, 'ORG_EDIT');
    const department = departmentById('EP-05-11', db, id);
    const row = toDepartmentRow(db, department);
    if (row.memberCount > 0 || row.childCount > 0) {
      fail('EP-05-11', 422, 'MSG-77', { params: { ten: department.name, n: row.memberCount, m: row.childCount } });
    }
    db.departments = db.departments.filter((candidate) => candidate.id !== id);
    // Chức danh chỉ áp dụng cho đơn vị vừa xoá trở thành chức danh dùng chung
    for (const position of db.positions) {
      if (position.departmentId === id) position.departmentId = null;
    }
    auditDepartment(db, user.id, department, `Xoá đơn vị ${department.code} — ${department.name}`, true);
    saveDb();
  },
};
