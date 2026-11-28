/**
 * Cổng vận hành nền tảng: giám sát mức sử dụng, sao lưu và phục hồi.
 * Chỉ quản trị viên nền tảng gọi được.
 */
import type { DownloadedFile } from '@/lib/api/download';
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type {
  BackupRow,
  RestoreInput,
  RestoreInspection,
  UsageFilter,
  UsagePage,
  UsageQuery,
} from '../types/operations';

import { operationsHttpApi } from './operationsHttpApi';

/** Các thao tác vận hành mà giao diện quản trị nền tảng cần. */
export interface OperationsApi {
  /** Một trang bảng giám sát kèm số đếm chân bảng; mặc định doanh nghiệp nguy cấp nhất lên đầu. */
  listUsages(query: UsageQuery): Promise<UsagePage>;
  /** Xuất bảng giám sát đúng bộ lọc ra tệp. */
  exportUsages(filter: UsageFilter): Promise<DownloadedFile>;
  /** Lịch sử bản sao của một doanh nghiệp, mới nhất trước. */
  listBackups(tenantId: number, page: number, size: number): Promise<Page<BackupRow>>;
  /** Sao lưu ngay; không kết nối được CSDL doanh nghiệp → 503. */
  createBackup(tenantId: number): Promise<BackupRow>;
  /** Tải tệp bản sao; tệp đã bị dọn theo chính sách giữ 7 bản → 422. */
  downloadBackup(backupId: number): Promise<DownloadedFile>;
  /** Tải tệp bản sao lên và đọc phần đầu; báo lỗi khi sai định dạng hoặc tệp thuộc doanh nghiệp khác. */
  inspectRestore(tenantId: number, file: File): Promise<RestoreInspection>;
  /** Phục hồi — ghi đè toàn bộ CSDL của doanh nghiệp sau xác nhận hai bước. */
  restoreTenant(tenantId: number, input: RestoreInput): Promise<void>;
}

/** Cổng vận hành — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const operationsApi = selectAdapter<OperationsApi>(operationsHttpApi, () =>
  import('@/testing/mocks/operationsMockApi').then((m) => m.operationsMockApi),
);
