/**
 * Bộ điều hợp MOCK của danh bạ người dùng: cần quyền `USER_VIEW`, chỉ người trong vùng dữ liệu của doanh nghiệp trong phiên,
 * không gồm người đã xoá mềm.
 */
import type { UserDirectoryApi } from '@/lib/directory/userDirectoryApi';
import type { UserSummary } from '@/types/directory';
import type { UserStatus } from '@/types/enums';

import { requirePermission } from './guard';
import { resolveAvatarUrl } from './imageStore';
import type { MockUser } from './model';
import { delay } from './mockServer';
import { matchesQuery, paginate } from './query';
import { tenantSession } from './tenantContext';

/** Mặc định khi không truyền `status`: chỉ người đang hoạt động. */
const DEFAULT_STATUSES: UserStatus[] = ['ACTIVE'];

/** Đổi người dùng trong bảng thành dạng rút gọn của ô chọn người. */
function toSummary(tenantCode: string, user: MockUser): UserSummary {
  const avatarUrl = resolveAvatarUrl(tenantCode, user.id, user.avatarUrl);
  return { id: user.id, username: user.username, fullName: user.fullName, avatarUrl, status: user.status };
}

/** Bộ điều hợp mock của danh bạ người dùng. */
export const userDirectoryMockApi: UserDirectoryApi = {
  async searchUsers({ q, status, size }) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-22');
    requirePermission('EP-05-22', db, user, 'USER_VIEW');
    const statuses = status?.length ? status : DEFAULT_STATUSES;
    const rows = db.users
      .filter((candidate) => candidate.deletedAt === null && statuses.includes(candidate.status))
      .filter((candidate) => matchesQuery(q, candidate.fullName, candidate.username, candidate.email))
      .map((candidate) => toSummary(tenant.code, candidate));
    const sortGetters = { fullName: (row: UserSummary) => row.fullName, username: (row: UserSummary) => row.username };
    return paginate('EP-05-22', rows, { page: 0, size }, sortGetters, 'fullName,asc');
  },
};
