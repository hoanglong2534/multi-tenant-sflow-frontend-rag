/**
 * Bộ điều hợp MOCK của danh mục tổ chức rút gọn (cây đơn vị, vai trò, chức danh) cho ô chọn ở feature khác. Ngoài người có
 * quyền xem tổ chức, vai trò, chức danh, người cấu hình quy trình cũng được đọc — không thì không chọn được bộ phận, vai trò
 * xử lý cho bước; người quản lý kho tri thức đọc được cây đơn vị và vai trò để đặt phạm vi được đọc của tài liệu.
 */
import type { OrgDirectoryApi } from '@/lib/directory/orgDirectoryApi';
import type { DirectoryDepartment } from '@/types/directory';

import { requirePermission } from './guard';
import { delay } from './mockServer';
import { buildDepartmentTree } from './orgTree';
import { tenantSession } from './tenantContext';

/** Rút cây đơn vị đầy đủ về phần ô chọn cần. */
function toDirectoryTree(nodes: ReturnType<typeof buildDepartmentTree>): DirectoryDepartment[] {
  return nodes.map((node) => ({ id: node.id, deptCode: node.deptCode, deptName: node.deptName, children: toDirectoryTree(node.children) }));
}

/** Bộ điều hợp mock của cổng danh mục tổ chức. */
export const orgDirectoryMockApi: OrgDirectoryApi = {
  async getDepartmentTree() {
    await delay();
    const { db, user } = tenantSession('EP-05-07');
    requirePermission('EP-05-07', db, user, 'ORG_VIEW', 'ORG_EDIT', 'WORKFLOW_EDIT', 'KNOWLEDGE_MANAGE');
    return toDirectoryTree(buildDepartmentTree(db));
  },

  async listRoles() {
    await delay();
    const { db, user } = tenantSession('EP-05-16');
    requirePermission('EP-05-16', db, user, 'ROLE_VIEW', 'ROLE_EDIT', 'POSITION_EDIT', 'WORKFLOW_EDIT', 'KNOWLEDGE_MANAGE');
    return db.roles
      .map((role) => ({ id: role.id, roleCode: role.code, roleName: role.name }))
      .sort((a, b) => a.roleName.localeCompare(b.roleName, 'vi'));
  },

  async listPositions() {
    await delay();
    const { db, user } = tenantSession('EP-05-12');
    requirePermission('EP-05-12', db, user, 'POSITION_VIEW', 'POSITION_EDIT', 'WORKFLOW_EDIT');
    return db.positions
      .map((position) => ({ id: position.id, positionCode: position.code, positionName: position.name, rankLevel: position.rankLevel }))
      .sort((a, b) => a.rankLevel - b.rankLevel);
  },
};
