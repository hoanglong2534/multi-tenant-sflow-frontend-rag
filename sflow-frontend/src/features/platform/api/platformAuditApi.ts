/** Cổng nhật ký nền tảng. Nhật ký chỉ ghi thêm: không có điểm cuối sửa hay xoá. */
import type { DownloadedFile } from '@/lib/api/download';
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type { PlatformAuditFilter, PlatformAuditQuery, PlatformAuditRow } from '../types/operations';

import { platformAuditHttpApi } from './platformAuditHttpApi';

/** Các thao tác với nhật ký nền tảng mà giao diện cần. */
export interface PlatformAuditApi {
  /** Một trang nhật ký theo bộ lọc, mới nhất trước. */
  listPlatformAuditLogs(query: PlatformAuditQuery): Promise<Page<PlatformAuditRow>>;
  /** Xuất nhật ký đúng bộ lọc ra tệp. */
  exportPlatformAuditLogs(filter: PlatformAuditFilter): Promise<DownloadedFile>;
}

/** Cổng nhật ký nền tảng — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const platformAuditApi = selectAdapter<PlatformAuditApi>(platformAuditHttpApi, () =>
  import('@/testing/mocks/platformAuditMockApi').then((m) => m.platformAuditMockApi),
);
