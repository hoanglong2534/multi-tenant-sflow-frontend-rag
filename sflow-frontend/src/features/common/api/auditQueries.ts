/** Hook dữ liệu của trang Nhật ký hoạt động doanh nghiệp. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';

import type { AuditLogQuery } from '../types/audit';

import { auditApi, type AuditApi } from './auditApi';

/**
 * Tải một trang nhật ký theo bộ lọc; chuyển trang vẫn giữ trang cũ trên màn trong lúc tải.
 * @param enabled `false` khi khoảng ngày đang sai — không gọi máy chủ.
 */
export function useAuditLogs(query: AuditLogQuery, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.audit.list(query),
    queryFn: () => auditApi.listAuditLogs(query),
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Xuất ra tệp theo đúng bộ lọc đang xem — nút Xuất của trang gọi hàm này. */
export const exportAuditLogs: AuditApi['exportAuditLogs'] = (...args) => auditApi.exportAuditLogs(...args);
