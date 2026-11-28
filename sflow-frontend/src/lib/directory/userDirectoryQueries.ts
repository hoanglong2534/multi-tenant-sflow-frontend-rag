/** Hook tìm người trong doanh nghiệp cho ô chọn người ở mọi feature. */
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';

import { userDirectoryApi, type UserDirectoryQuery } from './userDirectoryApi';

/**
 * Gợi ý người theo từ khoá. Lỗi (thường là thiếu quyền xem người dùng) không báo — ô chỉ không có gợi ý.
 * @param enabled `false` khi ô chưa mở lần nào — chưa gọi máy chủ.
 */
export function useUserDirectorySearch(query: UserDirectoryQuery, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.directory.users(query),
    queryFn: () => userDirectoryApi.searchUsers(query),
    enabled,
    meta: { errorMode: 'silent' },
  });
}
