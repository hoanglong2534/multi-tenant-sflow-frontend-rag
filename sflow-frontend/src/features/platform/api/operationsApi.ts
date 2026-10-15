/**
 * CỔNG vận hành nền tảng (MOD-03) — 07 §7.5, EP-03-32 → 41: giám sát mức sử dụng (SCR-21), nâng cấp cấu trúc
 * (SCR-22), sao lưu và phục hồi (SCR-23). Chỉ System Admin gọi được.
 */
import type { DownloadedFile } from '@/lib/api/download';
import type { Page } from '@/lib/api/pagination';
import { selectAdapter } from '@/lib/api/selectAdapter';

import type {
  BackupRow,
  RestoreInput,
  RestoreInspection,
  SchemaUpgradeRow,
  SchemaVersions,
  UsageFilter,
  UsagePage,
  UsageQuery,
} from '../types/operations';

import { operationsHttpApi } from './operationsHttpApi';

/** Các thao tác vận hành mà giao diện quản trị nền tảng cần. */
export interface OperationsApi {
  /** Một trang bảng giám sát kèm số đếm chân bảng; mặc định tenant nguy cấp nhất lên đầu (EP-03-32). */
  listUsages(query: UsageQuery): Promise<UsagePage>;
  /** Xuất bảng giám sát đúng bộ lọc ra tệp (EP-03-33, FR-67). */
  exportUsages(filter: UsageFilter): Promise<DownloadedFile>;
  /** Phiên bản đích và phiên bản của mọi tenant (EP-03-34). */
  getSchemaVersions(): Promise<SchemaVersions>;
  /** Chạy nâng cấp tuần tự cho các tenant đã chọn — lỗi không lan; trả mã lần chạy để hỏi tiến trình (EP-03-35). */
  startSchemaUpgrade(tenantIds: number[]): Promise<{ runCode: string }>;
  /** Kết quả từng tenant của một lần chạy; giao diện hỏi mỗi 2 giây khi còn dòng đang chạy (EP-03-36). */
  listSchemaUpgrades(runCode: string): Promise<Page<SchemaUpgradeRow>>;
  /** Lịch sử bản sao của một tenant, mới nhất trước (EP-03-37). */
  listBackups(tenantId: number, page: number, size: number): Promise<Page<BackupRow>>;
  /** Sao lưu ngay; vùng dữ liệu không kết nối được → 503 MSG-51 (EP-03-38). */
  createBackup(tenantId: number): Promise<BackupRow>;
  /** Tải tệp bản sao; tệp đã bị dọn → 422 MSG-56 (EP-03-39). */
  downloadBackup(backupId: number): Promise<DownloadedFile>;
  /** Tải tệp bản sao lên và đọc phần đầu; sai định dạng → MSG-54, khác tenant đích → MSG-55 (EP-03-40). */
  inspectRestore(tenantId: number, file: File): Promise<RestoreInspection>;
  /** Phục hồi — ghi đè toàn bộ vùng dữ liệu của tenant sau xác nhận hai bước (EP-03-41). */
  restoreTenant(tenantId: number, input: RestoreInput): Promise<void>;
}

/** Cổng vận hành — tự chọn bộ điều hợp mock hay HTTP theo `VITE_API_MODE`. */
export const operationsApi = selectAdapter<OperationsApi>(operationsHttpApi, () =>
  import('@/testing/mocks/operationsMockApi').then((m) => m.operationsMockApi),
);
