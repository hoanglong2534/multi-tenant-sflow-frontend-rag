/** Cổng nhật ký hoạt động của doanh nghiệp. Nhật ký chỉ ghi thêm: không có điểm cuối sửa hay xoá. */
import type { DownloadedFile } from '@/lib/api/download';
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { AuditLogFilter, AuditLogQuery, AuditLogRow } from '../types/audit';

import { auditHttpApi } from './auditHttpApi';

/** Các thao tác với nhật ký tenant mà giao diện cần. */
export interface AuditApi {
  /** Lấy một trang nhật ký theo bộ lọc, mới nhất trước; cần quyền xem nhật ký (`AUDIT_VIEW`). */
  listAuditLogs(query: AuditLogQuery): Promise<Page<AuditLogRow>>;
  /** Xuất toàn bộ nhật ký đúng bộ lọc ra tệp, tối đa 50.000 dòng. */
  exportAuditLogs(filter: AuditLogFilter): Promise<DownloadedFile>;
}

/** Cổng nhật ký tenant — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const auditApi = selectAdapter<AuditApi>(auditHttpApi, () => import('@/testing/mocks/auditMockApi').then((m) => m.auditMockApi));
