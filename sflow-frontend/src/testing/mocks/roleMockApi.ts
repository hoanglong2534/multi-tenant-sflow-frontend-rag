/** Bộ điều hợp MOCK của vai trò — hiện chỉ có danh sách vai trò kèm số quyền và số người giữ, trong vùng dữ liệu của phiên. */
import type { RoleApi } from '@/features/organization/api/roleApi';
import type { RoleOption } from '@/features/organization/types/organization';

import { requirePermission } from './guard';
import { ROLE_PERMISSIONS } from './model';
import { delay } from './mockServer';
import { matchesQuery, paginate } from './query';
import { tenantSession } from './tenantContext';

/** Bộ điều hợp mock của cổng vai trò. */
export const roleMockApi: RoleApi = {
  async listRoles({ q, ...page }) {
    await delay();
    const { db, user } = tenantSession('EP-05-16');
    // Trang chức danh cần danh sách vai trò để chọn vai trò mặc định, nên người sửa chức danh cũng được đọc
    requirePermission('EP-05-16', user, 'ROLE_VIEW', 'ROLE_EDIT', 'POSITION_EDIT');
    const rows: RoleOption[] = db.roles
      .filter((role) => matchesQuery(q, role.code, role.name))
      .map((role) => ({
        id: role.id,
        roleCode: role.code,
        roleName: role.name,
        isSystem: role.isSystem,
        permissionCount: ROLE_PERMISSIONS[role.code].length,
        holderCount: db.users.filter((member) => member.roles.includes(role.code) && member.status !== 'INACTIVE').length,
      }));
    return paginate('EP-05-16', rows, page, { roleName: (row: RoleOption) => row.roleName }, null);
  },
};
