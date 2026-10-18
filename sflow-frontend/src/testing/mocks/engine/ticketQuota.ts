/**
 * Hạn mức số đơn trong tháng và dung lượng tệp của gói — "máy chủ mock" đọc và tăng bộ đếm mức dùng tháng hiện tại ở Master.
 * Bộ đếm do hệ thống tự cập nhật trong phiên doanh nghiệp (siêu dữ liệu vận hành), đặt lại theo tháng dương lịch.
 */
import type { TicketQuota } from '@/features/ticket/types/ticket';
import type { EndpointCode } from '@/lib/api/envelope';

import { getDb } from '../db';
import type { MockTenant, MockUsage } from '../model';
import { currentMonth, fail } from '../mockServer';
import { packageOf } from '../tenantContext';

const MB_PER_GB = 1024;
const BYTES_PER_MB = 1024 * 1024;

/** Dòng mức dùng tháng hiện tại của doanh nghiệp; sang tháng mới chưa có dòng thì tạo dòng bằng 0 (giữ dung lượng). */
export function currentUsageRow(tenant: MockTenant): MockUsage {
  const master = getDb().master;
  const month = currentMonth();
  const existing = master.usages.find((usage) => usage.tenantId === tenant.id && usage.periodMonth === month);
  if (existing) return existing;
  const previous = master.usages
    .filter((usage) => usage.tenantId === tenant.id)
    .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth))[0];
  const row: MockUsage = {
    tenantId: tenant.id,
    periodMonth: month,
    userCount: previous?.userCount ?? 0,
    departmentCount: previous?.departmentCount ?? 0,
    storageUsedMb: previous?.storageUsedMb ?? 0,
    formTemplateCount: previous?.formTemplateCount ?? 0,
    ticketCount: 0,
    aiCallCount: 0,
    knowledgeChunkCount: previous?.knowledgeChunkCount ?? 0,
    updatedAt: new Date().toISOString(),
  };
  master.usages.push(row);
  return row;
}

/** Hạn mức số đơn tháng của doanh nghiệp: tên gói, số tối đa (`null` = không giới hạn), số đã gửi. */
export function ticketQuotaOf(tenant: MockTenant): TicketQuota {
  const usage = currentUsageRow(tenant);
  const pkg = packageOf(tenant);
  return { packageName: pkg.packageName, limit: pkg.maxTicketsPerMonth, used: usage.ticketCount, month: usage.periodMonth };
}

/** `true` khi gửi thêm một đơn sẽ vượt hạn mức số đơn tháng. */
export function isTicketQuotaReached(quota: TicketQuota): boolean {
  return quota.limit !== null && quota.used + 1 > quota.limit;
}

/** Đếm thêm một đơn vào bộ đếm tháng hiện tại. */
export function countSubmittedTicket(tenant: MockTenant): void {
  const usage = currentUsageRow(tenant);
  usage.ticketCount += 1;
  usage.updatedAt = new Date().toISOString();
}

/** Dung lượng gói (MB) và đã dùng (MB); `limitMb` `null` = không giới hạn. */
export function storageOf(tenant: MockTenant): { packageName: string; limitMb: number | null; usedMb: number } {
  const pkg = packageOf(tenant);
  const usage = currentUsageRow(tenant);
  const limitMb = pkg.storageLimitGb === null ? null : pkg.storageLimitGb * MB_PER_GB;
  return { packageName: pkg.packageName, limitMb, usedMb: usage.storageUsedMb };
}

/** Cộng hoặc trừ dung lượng tệp vào bộ đếm (byte; số âm khi gỡ tệp). */
export function addStorageBytes(tenant: MockTenant, bytes: number): void {
  const usage = currentUsageRow(tenant);
  usage.storageUsedMb = Math.max(0, usage.storageUsedMb + bytes / BYTES_PER_MB);
  usage.updatedAt = new Date().toISOString();
}

/** Chặn bằng 429 "vượt hạn mức dung lượng" khi thêm tệp `bytes` byte sẽ vượt dung lượng của gói — tệp đính kèm đơn và tài liệu tri thức dùng chung hạn mức. */
export function assertStorageLeft(endpoint: EndpointCode, tenant: MockTenant, bytes: number): void {
  const storage = storageOf(tenant);
  if (storage.limitMb === null) return;
  if (storage.usedMb + bytes / BYTES_PER_MB > storage.limitMb) {
    fail(endpoint, 429, 'MSG-41', {
      params: { tenGoi: storage.packageName, hanMuc: storage.limitMb / MB_PER_GB, hienTai: (storage.usedMb / MB_PER_GB).toFixed(2) },
    });
  }
}
