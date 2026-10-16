/**
 * Hàm dùng chung của mock cho cây tổ chức: đổi bản ghi thành dòng trả về, dựng cây lồng nhau, kiểm vòng lặp bằng cách
 * duyệt ngược lên gốc, kiểm "cấp con phải là cấp liền sau cấp cha", đánh lại cấp cả nhánh khi kéo thả.
 * Chỉ làm việc trên vùng dữ liệu của một doanh nghiệp được truyền vào.
 */
import type { DepartmentNode, DepartmentRow, PersonRef } from '@/features/organization/types/organization';
import type { EndpointCode } from '@/lib/api/envelope';

import type { MockDepartment, MockOrgLevel, TenantDb } from './model';
import { fail } from './mockServer';

/** Tìm cấp theo khoá; không có → 422 như máy chủ báo dữ liệu tham chiếu sai. */
export function levelById(endpoint: EndpointCode, db: TenantDb, levelId: number): MockOrgLevel {
  const level = db.orgLevels.find((candidate) => candidate.id === levelId);
  if (!level) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'levelId', message: '' }] });
  return level;
}

/** Tìm đơn vị theo khoá; không có → 404. */
export function departmentById(endpoint: EndpointCode, db: TenantDb, id: number): MockDepartment {
  const department = db.departments.find((candidate) => candidate.id === id);
  if (!department) fail(endpoint, 404, 'MSG-32');
  return department;
}

/** Thứ tự cấp của một đơn vị (1 = cấp gốc). */
export function levelOrderOf(db: TenantDb, department: MockDepartment): number {
  return db.orgLevels.find((level) => level.id === department.levelId)?.levelOrder ?? 0;
}

/** Họ tên của một người trong doanh nghiệp, dạng tham chiếu ngắn; `null` khi không có người đó. */
function personRef(db: TenantDb, userId: number | null): PersonRef | null {
  if (userId === null) return null;
  const user = db.users.find((candidate) => candidate.id === userId);
  return user ? { id: user.id, fullName: user.fullName } : null;
}

/** Đổi một đơn vị thành dòng trả về: kèm cấp, đơn vị cha, trưởng, phó, số nhân viên, số đơn vị con. */
export function toDepartmentRow(db: TenantDb, department: MockDepartment): DepartmentRow {
  const level = db.orgLevels.find((candidate) => candidate.id === department.levelId);
  const parent = db.departments.find((candidate) => candidate.id === department.parentId);
  // Người đã xoá mềm không còn tính là thành viên đơn vị
  const memberCount = db.users.filter((user) => user.departmentId === department.id && user.status !== 'INACTIVE').length;
  const childCount = db.departments.filter((candidate) => candidate.parentId === department.id).length;
  return {
    id: department.id,
    deptCode: department.code,
    deptName: department.name,
    description: department.description,
    level: { id: department.levelId, levelOrder: level?.levelOrder ?? 0, levelName: level?.name ?? '' },
    parent: parent ? { id: parent.id, deptName: parent.name } : null,
    manager: personRef(db, department.managerId),
    deputyManager: personRef(db, department.deputyManagerId),
    memberCount,
    childCount,
  };
}

/** Dựng cây lồng nhau; trong mỗi nhánh đơn vị con sắp theo tên. */
export function buildDepartmentTree(db: TenantDb): DepartmentNode[] {
  const byName = (a: DepartmentNode, b: DepartmentNode) => a.deptName.localeCompare(b.deptName, 'vi');
  const nodeOf = (department: MockDepartment): DepartmentNode => ({
    ...toDepartmentRow(db, department),
    children: db.departments
      .filter((child) => child.parentId === department.id)
      .map(nodeOf)
      .sort(byName),
  });
  return db.departments
    .filter((department) => department.parentId === null)
    .map(nodeOf)
    .sort(byName);
}

/** `true` khi `candidateId` là chính `departmentId` hoặc nằm đâu đó phía trên nó — duyệt ngược từng bước lên gốc. */
export function isSelfOrAncestor(db: TenantDb, candidateId: number, departmentId: number): boolean {
  let current: MockDepartment | undefined = db.departments.find((department) => department.id === departmentId);
  // Giới hạn số bước để dữ liệu hỏng (đã có vòng) không làm treo trình duyệt
  for (let step = 0; current && step <= db.departments.length; step += 1) {
    if (current.id === candidateId) return true;
    const parentId = current.parentId;
    current = db.departments.find((department) => department.id === parentId);
  }
  return false;
}

/** Mọi đơn vị trong nhánh của `root`, gồm cả `root`. */
export function branchOf(db: TenantDb, root: MockDepartment): MockDepartment[] {
  const branch = [root];
  for (let index = 0; index < branch.length; index += 1) {
    const current = branch[index];
    if (!current) break;
    branch.push(...db.departments.filter((department) => department.parentId === current.id));
  }
  return branch;
}

/**
 * Chặn khi đặt `departmentId` làm con của `parentId` sẽ tạo vòng, kể cả gián tiếp qua nhiều cấp → 422 câu báo vòng lặp.
 * @param departmentId `null` khi đang thêm đơn vị mới (không thể tạo vòng).
 */
export function assertNoCycle(endpoint: EndpointCode, db: TenantDb, departmentId: number | null, parentId: number | null): void {
  if (departmentId === null || parentId === null) return;
  // Cha mới nằm trong nhánh của chính đơn vị → đơn vị sẽ thành tổ tiên của chính nó
  if (isSelfOrAncestor(db, departmentId, parentId)) {
    const department = departmentById(endpoint, db, departmentId);
    const parent = departmentById(endpoint, db, parentId);
    fail(endpoint, 422, 'MSG-75', { params: { donViA: department.name, donViB: parent.name } });
  }
}

/** Chặn khi cấp chọn không phải cấp liền sau cấp của đơn vị cha (đơn vị gốc phải ở cấp 1) → 422 câu báo sai bậc cấp. */
export function assertNextLevel(endpoint: EndpointCode, db: TenantDb, parentId: number | null, levelId: number): void {
  const level = levelById(endpoint, db, levelId);
  if (parentId === null) {
    if (level.levelOrder !== 1) {
      const top = db.orgLevels.find((candidate) => candidate.levelOrder === 1);
      fail(endpoint, 422, 'MSG-76', { params: { tenCapCha: '—', tenCapCon: top?.name ?? '' } });
    }
    return;
  }
  const parent = departmentById(endpoint, db, parentId);
  const parentOrder = levelOrderOf(db, parent);
  if (level.levelOrder === parentOrder + 1) return;
  const parentLevel = db.orgLevels.find((candidate) => candidate.levelOrder === parentOrder);
  const expected = db.orgLevels.find((candidate) => candidate.levelOrder === parentOrder + 1);
  fail(endpoint, 422, 'MSG-76', {
    params: { tenCapCha: parentLevel?.name ?? '', tenCapCon: expected?.name ?? '—' },
  });
}
