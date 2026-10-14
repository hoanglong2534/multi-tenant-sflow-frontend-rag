/** Bộ điều hợp MOCK của danh bạ người dùng — EP-05-22: quyền `USER_VIEW`, chỉ người trong vùng dữ liệu của tenant phiên. */
import type { UserDirectoryApi } from '@/lib/directory/userDirectoryApi';
import type { UserSummary } from '@/types/directory';
import type { UserStatus } from '@/types/enums';

import { requirePermission } from './guard';
import type { MockUser } from './model';
import { delay } from './mockServer';
import { matchesQuery, paginate } from './query';
import { tenantSession } from './tenantContext';

/** Mặc định của EP-05-22 khi không truyền `status`: chỉ người đang hoạt động. */
const DEFAULT_STATUSES: UserStatus[] = ['ACTIVE'];

/** Đổi người dùng trong bảng thành dạng rút gọn của ô chọn người. */
function toSummary(user: MockUser): UserSummary {
  return { id: user.id, username: user.username, fullName: user.fullName, avatarUrl: null, status: user.status };
}

/** Bộ điều hợp mock của danh bạ người dùng. */
export const userDirectoryMockApi: UserDirectoryApi = {
  async searchUsers({ q, status, size }) {
    await delay();
    const { db, user } = tenantSession('EP-05-22');
    requirePermission('EP-05-22', user, 'USER_VIEW');
    const statuses = status?.length ? status : DEFAULT_STATUSES;
    const rows = db.users
      .filter((candidate) => statuses.includes(candidate.status))
      .filter((candidate) => matchesQuery(q, candidate.fullName, candidate.username, candidate.email))
      .map(toSummary);
    const sortGetters = { fullName: (row: UserSummary) => row.fullName, username: (row: UserSummary) => row.username };
    return paginate('EP-05-22', rows, { page: 0, size }, sortGetters, 'fullName,asc');
  },
};
