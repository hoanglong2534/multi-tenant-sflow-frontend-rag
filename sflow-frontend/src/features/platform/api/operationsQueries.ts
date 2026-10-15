/** Hook dữ liệu của phần vận hành nền tảng: giám sát, nâng cấp, sao lưu, nhật ký nền tảng, tài khoản quản trị. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query/queryKeys';
import { useAppMutation } from '@/lib/query/useAppMutation';
import type { SystemAdminStatus } from '@/types/enums';

import type { PlatformAuditQuery, RestoreInput, SystemAdminCreateInput, SystemAdminQuery, UsageQuery } from '../types/operations';

import { operationsApi } from './operationsApi';
import { platformAuditApi } from './platformAuditApi';
import { systemAdminApi } from './systemAdminApi';

/** Chu kỳ hỏi kết quả nâng cấp khi còn doanh nghiệp đang chạy hoặc đang chờ, mili giây. */
const UPGRADE_POLL_MS = 2_000;

// ─── Giám sát tài nguyên ──────────────────────────────────────────────────────────────────────────────

/** Một trang bảng giám sát; đổi trang, đổi lọc vẫn giữ bảng cũ trên màn trong lúc tải. */
export function useUsages(query: UsageQuery) {
  return useQuery({
    queryKey: queryKeys.operations.usages(query),
    queryFn: () => operationsApi.listUsages(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

// ─── Nâng cấp cấu trúc dữ liệu ─────────────────────────────────────────────────────────────────────

/** Phiên bản đích và phiên bản của mọi tenant. */
export function useSchemaVersions() {
  return useQuery({
    queryKey: queryKeys.operations.schemaVersions,
    queryFn: () => operationsApi.getSchemaVersions(),
    meta: { errorMode: 'inline' },
  });
}

/**
 * Kết quả từng tenant của lần chạy đang theo dõi; tự hỏi lại mỗi 2 giây tới khi đủ `expectedCount` dòng và không dòng
 * nào còn `RUNNING`.
 * @param runCode mã lần chạy; `null` khi chưa chạy — không gọi máy chủ.
 * @param expectedCount số tenant đã gửi đi chạy.
 */
export function useUpgradeRun(runCode: string | null, expectedCount: number) {
  return useQuery({
    queryKey: queryKeys.operations.upgradeRun(runCode ?? ''),
    queryFn: () => operationsApi.listSchemaUpgrades(runCode ?? ''),
    enabled: runCode !== null,
    refetchInterval: (query) => {
      const rows = query.state.data?.items ?? [];
      const isFinished = rows.length >= expectedCount && rows.every((row) => row.status !== 'RUNNING');
      return isFinished ? false : UPGRADE_POLL_MS;
    },
    meta: { errorMode: 'inline' },
  });
}

/** Bắt đầu một lần nâng cấp cho các tenant đã chọn. */
export function useStartSchemaUpgrade() {
  return useAppMutation({
    mutationFn: (tenantIds: number[]) => operationsApi.startSchemaUpgrade(tenantIds),
  });
}

// ─── Sao lưu, phục hồi ─────────────────────────────────────────────────────────────────────

/**
 * Lịch sử bản sao của một tenant.
 * @param tenantId `undefined` khi chưa chọn doanh nghiệp — không gọi máy chủ.
 */
export function useBackups(tenantId: number | undefined, page: number, size: number) {
  return useQuery({
    queryKey: queryKeys.operations.backups(tenantId ?? 0, page, size),
    queryFn: () => operationsApi.listBackups(tenantId ?? 0, page, size),
    enabled: tenantId !== undefined,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Sao lưu ngay; xong thì làm mới lịch sử và chuông cảnh báo (lần lỗi cũng sinh cảnh báo). */
export function useCreateBackup() {
  return useAppMutation({
    mutationFn: (tenantId: number) => operationsApi.createBackup(tenantId),
    invalidate: [queryKeys.operations.all, queryKeys.platformAudit.all],
  });
}

/** Tải tệp một bản sao; tệp đã bị dọn thì bộ xử lý lỗi chung báo. */
export function useDownloadBackup() {
  return useAppMutation({ mutationFn: (backupId: number) => operationsApi.downloadBackup(backupId) });
}

/** Tải tệp bản sao lên để đọc phần đầu. Lỗi (sai định dạng, khác doanh nghiệp) hiện tại chỗ dưới ô chọn tệp. */
export function useInspectRestore() {
  return useAppMutation({
    mutationFn: ({ tenantId, file }: { tenantId: number; file: File }) => operationsApi.inspectRestore(tenantId, file),
    errorMode: 'inline',
  });
}

/** Phục hồi một doanh nghiệp. Lỗi hiện trong popup xác nhận; xong báo "Đã lưu thay đổi" và làm mới mọi bảng liên quan. */
export function useRestoreTenant() {
  return useAppMutation({
    mutationFn: ({ tenantId, input }: { tenantId: number; input: RestoreInput }) => operationsApi.restoreTenant(tenantId, input),
    successCode: 'MSG-01',
    invalidate: [queryKeys.operations.all, queryKeys.platformAudit.all, queryKeys.tenants.all],
    errorMode: 'inline',
  });
}

// ─── Nhật ký nền tảng ──────────────────────────────────────────────────────────────────────

/**
 * Một trang nhật ký nền tảng theo bộ lọc.
 * @param enabled `false` khi khoảng ngày đang sai — không gọi máy chủ.
 */
export function usePlatformAuditLogs(query: PlatformAuditQuery, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.platformAudit.list(query),
    queryFn: () => platformAuditApi.listPlatformAuditLogs(query),
    enabled,
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

// ─── Tài khoản quản trị nền tảng ────────────────────────────────────────────────────────────────────

/** Một trang tài khoản quản trị nền tảng. */
export function useSystemAdmins(query: SystemAdminQuery) {
  return useQuery({
    queryKey: queryKeys.systemAdmins.list(query),
    queryFn: () => systemAdminApi.listSystemAdmins(query),
    placeholderData: keepPreviousData,
    meta: { errorMode: 'inline' },
  });
}

/** Các bảng cần làm mới sau mỗi thao tác trên tài khoản quản trị. */
const AFTER_ADMIN_WRITE = [queryKeys.systemAdmins.all, queryKeys.platformAudit.all];

/** Tạo tài khoản. Lỗi hiện tại chỗ trên biểu mẫu (trùng tên đăng nhập hoặc thư, ô sai); trang tự báo "đã lưu" hoặc "chưa gửi được thư" theo `mailSent`. */
export function useCreateSystemAdmin() {
  return useAppMutation({
    mutationFn: (input: SystemAdminCreateInput) => systemAdminApi.createSystemAdmin(input),
    invalidate: AFTER_ADMIN_WRITE,
    errorMode: 'inline',
  });
}

/** Khoá hoặc mở khoá; khoá tài khoản hoạt động cuối cùng thì bộ xử lý lỗi chung báo không khoá được. */
export function useSetSystemAdminStatus() {
  return useAppMutation({
    mutationFn: ({ id, targetStatus }: { id: number; targetStatus: SystemAdminStatus }) =>
      systemAdminApi.setSystemAdminStatus(id, targetStatus),
    successCode: 'MSG-01',
    invalidate: AFTER_ADMIN_WRITE,
  });
}

/** Gỡ khoá tạm do dò mật khẩu. */
export function useUnlockSystemAdminLogin() {
  return useAppMutation({
    mutationFn: (id: number) => systemAdminApi.unlockSystemAdminLogin(id),
    successCode: 'MSG-01',
    invalidate: AFTER_ADMIN_WRITE,
  });
}

/** Đặt lại mật khẩu; trang tự báo "đã đặt lại và gửi thư" hoặc "chưa gửi được thư" theo `mailSent`. */
export function useResetSystemAdminPassword() {
  return useAppMutation({
    mutationFn: (id: number) => systemAdminApi.resetSystemAdminPassword(id),
    invalidate: AFTER_ADMIN_WRITE,
  });
}
