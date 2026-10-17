/**
 * Hàm dùng chung của các bộ mock KHU NỀN TẢNG (`/api/admin/**`): kiểm phiên quản trị viên nền tảng, tra doanh nghiệp / gói
 * theo khoá, và tính mức sử dụng so với hạn mức. Mọi điểm cuối nền tảng chỉ cần tài khoản quản trị nền tảng còn hoạt động.
 */
import type { QuotaKey } from '@/features/platform/types/package';
import type { UsageMetric } from '@/features/platform/types/tenant';
import type { EndpointCode } from '@/lib/api/envelope';

import { getDb } from './db';
import type { MockPackage, MockPackageQuotas, MockSystemAdmin, MockTenant, MockUsage } from './model';
import { currentMonth as currentVietnamMonth, fail, requireClaims } from './mockServer';
import { tenantDbOf } from './tenantContext';

const MB_PER_GB = 1024;

/** Tên bảy hạn mức của gói — trùng tên trường của `MockPackageQuotas`. */
export const MOCK_QUOTA_KEYS: readonly (keyof MockPackageQuotas)[] = [
  'maxUsers',
  'maxDepartments',
  'storageLimitGb',
  'maxFormTemplates',
  'maxTicketsPerMonth',
  'maxAiCallsPerMonth',
  'maxKnowledgeChunks',
];

/** Kiểm phiên phạm vi nền tảng: mã thông báo hợp lệ, System Admin còn hoạt động. */
export function requireSystemAdmin(endpoint: EndpointCode): MockSystemAdmin {
  const claims = requireClaims(endpoint, 'PLATFORM');
  const admin = getDb().master.systemAdmins.find((candidate) => String(candidate.id) === claims.sub);
  if (!admin) {
    fail(endpoint, 401, 'MSG-16');
  }
  if (admin.status !== 'ACTIVE') {
    fail(endpoint, 403, 'MSG-12');
  }
  return admin;
}

/** Tìm doanh nghiệp theo khoá; không có → 404. */
export function tenantById(endpoint: EndpointCode, id: number): MockTenant {
  const found = getDb().master.tenants.find((tenant) => tenant.id === id);
  if (!found) {
    fail(endpoint, 404, 'MSG-32');
  }
  return found;
}

/** Tìm gói theo khoá; không có → 404. */
export function packageById(endpoint: EndpointCode, id: number): MockPackage {
  const found = getDb().master.packages.find((item) => item.id === id);
  if (!found) {
    fail(endpoint, 404, 'MSG-32');
  }
  return found;
}

/** Tháng hiện tại dạng `yyyy-MM` theo giờ Việt Nam. */
export function currentMonth(): string {
  return currentVietnamMonth();
}

/**
 * Dòng mức sử dụng của doanh nghiệp trong tháng `month`; `undefined` khi chưa có số liệu.
 * Tháng hiện tại thì số người dùng, số đơn vị đếm thẳng từ vùng dữ liệu — tạo thêm người dùng là thấy ngay.
 */
export function usageOf(tenant: MockTenant, month = currentMonth()): MockUsage | undefined {
  const row = getDb().master.usages.find((usage) => usage.tenantId === tenant.id && usage.periodMonth === month);
  if (!row) {
    return undefined;
  }
  const db = tenantDbOf(tenant.code);
  if (month !== currentMonth() || !db) {
    return row;
  }
  // Người đã xoá mềm không tính vào hạn mức số người dùng
  const listedUsers = db.users.filter((user) => user.deletedAt === null);
  return { ...row, userCount: listedUsers.length, departmentCount: db.departments.length };
}

/** Mức đang dùng ứng với một hạn mức. Dung lượng đổi MB → GB, giữ hai chữ số thập phân. */
export function usedAmount(usage: MockUsage, key: keyof MockPackageQuotas): number {
  switch (key) {
    case 'maxUsers':
      return usage.userCount;
    case 'maxDepartments':
      return usage.departmentCount;
    case 'storageLimitGb':
      return Math.round((usage.storageUsedMb / MB_PER_GB) * 100) / 100;
    case 'maxFormTemplates':
      return usage.formTemplateCount;
    case 'maxTicketsPerMonth':
      return usage.ticketCount;
    case 'maxAiCallsPerMonth':
      return usage.aiCallCount;
    case 'maxKnowledgeChunks':
      return usage.knowledgeChunkCount;
  }
}

/** Một hạn mức bị vượt. */
export interface MockExceeded {
  /** Hạn mức bị vượt. */
  limit: keyof MockPackageQuotas;
  /** Mức đang dùng. */
  used: number;
  /** Hạn mức mới. */
  newLimit: number;
}

/** Các hạn mức mà mức đang dùng vượt quá nếu áp bộ hạn mức `quotas`. Hạn mức `null` (không giới hạn) không bao giờ bị vượt. */
export function exceededQuotas(usage: MockUsage | undefined, quotas: MockPackageQuotas): MockExceeded[] {
  if (!usage) {
    return [];
  }
  const result: MockExceeded[] = [];
  for (const key of MOCK_QUOTA_KEYS) {
    const newLimit = quotas[key];
    const used = usedAmount(usage, key);
    if (newLimit !== null && used > newLimit) {
      result.push({ limit: key, used, newLimit });
    }
  }
  return result;
}

/**
 * Bảy cặp *hạn mức / đã dùng / phần trăm* của một tháng theo gói đang dùng (tab Mức sử dụng, trang giám sát).
 * Phần trăm làm tròn tới số nguyên; hạn mức `null` (không giới hạn) hoặc `0` (gói không có mô-đun) thì phần trăm `null`.
 */
export function usageMetricsOf(pkg: MockPackageQuotas, usage: MockUsage): Record<QuotaKey, UsageMetric> {
  const metrics = {} as Record<QuotaKey, UsageMetric>;
  for (const key of MOCK_QUOTA_KEYS) {
    const limit = pkg[key];
    const used = usedAmount(usage, key);
    const percent = limit === null || limit === 0 ? null : Math.round((used / limit) * 100);
    metrics[key] = { limit, used, percent };
  }
  return metrics;
}
