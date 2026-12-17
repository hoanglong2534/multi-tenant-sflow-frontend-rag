/**
 * Bộ điều hợp MOCK của cổng doanh nghiệp — cùng giao diện TenantApi, cùng hành vi máy chủ thật:
 * mã doanh nghiệp duy nhất, không thuộc từ khoá dành riêng · khởi tạo nhận ngay rồi chạy sáu bước nền (provisioning.ts)
 * · chỉ ba chuyển trạng thái hợp lệ, sai → 409 · xoá dữ liệu khi đã chấm dứt đủ 90 ngày, chưa đủ → 422 ·
 * kỳ hợp đồng mới theo ba trường hợp (gia hạn, nâng gói, hạ gói) · đổi sang gói nhỏ hơn mức đang dùng phải xác nhận.
 * Mọi thao tác đổi dữ liệu ghi nhật ký nền tảng.
 */
import type { TenantApi } from '@/features/platform/api/tenantApi';
import type {
  InvoiceRef,
  ProvisionProgress,
  Subscription,
  TenantDetail,
  TenantEditableInfo,
  TenantInfo,
  TenantListItem,
  TenantUsage,
} from '@/features/platform/types/tenant';
import type { PlatformAuditAction, TenantStatus } from '@/types/enums';

import { recordPlatformAudit } from './audit';
import { toInvoiceBrief } from './billing';
import { getDb, saveDb, type MockSubscription, type MockTenant } from './db';
import { delay, fail, today } from './mockServer';
import type { MockProvisionStep, MockSystemAdmin } from './model';
import {
  currentMonth,
  exceededQuotas,
  packageById,
  requireSystemAdmin,
  tenantById,
  usageMetricsOf,
  usageOf,
} from './platformContext';
import { advanceProvision, PROVISION_STEPS, startProvision } from './provisioning';
import { matchesQuery, paginate } from './query';
import { connectionOf, LATEST_SCHEMA_VERSION } from './seed/master';
import { tenantDbOf } from './tenantContext';

const DAY_MS = 86_400_000;
const TENANT_CODE_PATTERN = /^[a-z0-9][a-z0-9-]{2,29}$/;
const TAX_CODE_PATTERN = /^[0-9]{10}(-[0-9]{3})?$/;
/** Từ khoá không được dùng làm mã doanh nghiệp. */
const RESERVED_CODES = ['www', 'api', 'admin', 'app', 'system'];
/** Ngày hiệu lực xa nhất cho phép khi khởi tạo, tính từ hôm nay. */
const MAX_EFFECTIVE_DAYS_AHEAD = 90;
/** Dữ liệu doanh nghiệp đã chấm dứt được giữ tối thiểu bấy nhiêu ngày. */
const RETENTION_DAYS = 90;
const REASON_MIN = 5;
const REASON_MAX = 500;
const MAX_CYCLES = 5;
/** Số kỳ và số hoá đơn gần nhất trả kèm chi tiết doanh nghiệp. */
const RECENT_LIMIT = 5;

/** Tên trạng thái tiếng Việt để điền vào câu báo "đang ở trạng thái … nên không thực hiện được" — máy chủ thật dựng câu theo ngôn ngữ người gọi. */
const STATUS_LABELS: Record<TenantStatus, string> = {
  PENDING: 'Chờ khởi tạo',
  PROVISIONING: 'Đang khởi tạo',
  PROVISION_FAILED: 'Khởi tạo lỗi',
  ACTIVE: 'Đang hoạt động',
  SUSPENDED: 'Tạm khoá',
  EXPIRED: 'Hết hạn',
  TERMINATED: 'Đã chấm dứt',
};

// ─── Ngày tháng ───────────────────────────────────────────────────────────────────────────────────────


/** Cộng `days` ngày vào một ngày `yyyy-MM-dd`. */
function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Ngày kết thúc của một khoảng `months` tháng bắt đầu từ `start` — ví dụ 2026-09-01 + 12 tháng → 2027-08-31. */
function endAfterMonths(start: string, months: number): string {
  const date = new Date(`${start}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return addDays(date.toISOString().slice(0, 10), -1);
}

/** Số ngày từ `from` tới `to` (cả hai là `yyyy-MM-dd`), tính cả hai đầu. */
function daysBetweenInclusive(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** Ngày `dd/MM/yyyy` để điền vào câu thông báo. */
function displayDay(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

// ─── Kiểm dữ liệu vào ─────────────────────────────────────────────────────────────────────────────────

/** Báo lỗi 400 cho đúng một ô. */
function failField(endpoint: `EP-${string}`, key: string): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
}

/** Kiểm lý do 5–500 ký tự. */
function requireReason(endpoint: `EP-${string}`, reason: string | undefined): string {
  const text = reason?.trim() ?? '';
  if (text.length < REASON_MIN || text.length > REASON_MAX) {
    failField(endpoint, 'reason');
  }
  return text;
}

/** Kiểm thông tin sửa được của doanh nghiệp (dùng khi khởi tạo và khi sửa). */
function validateInfo(endpoint: `EP-${string}`, info: TenantEditableInfo): void {
  const name = info.tenantName.trim();
  if (name.length < 3 || name.length > 200) failField(endpoint, 'tenantName');
  if (info.taxCode && !TAX_CODE_PATTERN.test(info.taxCode)) failField(endpoint, 'taxCode');
  if (!/^\S+@\S+\.\S+$/.test(info.adminEmail) || info.adminEmail.length > 100) failField(endpoint, 'adminEmail');
}

/** Báo 409 — doanh nghiệp không ở trạng thái cho phép thao tác này. */
function failWrongStatus(endpoint: `EP-${string}`, tenant: MockTenant): never {
  fail(endpoint, 409, 'MSG-34', { params: { doiTuong: 'Doanh nghiệp', ten: tenant.name, trangThai: STATUS_LABELS[tenant.status] } });
}

// ─── Dựng phản hồi ────────────────────────────────────────────────────────────────────────────────────

/** Cho các tenant đang khởi tạo chạy tiếp theo thời gian đã trôi — mock không có tiến trình nền. */
function advanceAll(): void {
  const db = getDb();
  for (const tenant of db.master.tenants) {
    advanceProvision(db.master, db.tenantDbs, tenant);
  }
}

/** Khối thông tin chung của tenant. */
function toInfo(tenant: MockTenant): TenantInfo {
  const pkg = packageById('EP-03-11', tenant.packageId);
  return {
    id: tenant.id,
    tenantCode: tenant.code,
    tenantName: tenant.name,
    taxCode: tenant.taxCode,
    adminEmail: tenant.adminEmail,
    phone: tenant.phone,
    address: tenant.address,
    defaultLanguage: tenant.defaultLanguage,
    status: tenant.status,
    provisionError: tenant.provisionError,
    package: { id: pkg.id, packageName: pkg.packageName },
    createdAt: tenant.createdAt,
    effectiveDate: tenant.effectiveDate,
    expireDate: tenant.expireDate,
    terminatedAt: tenant.terminatedAt,
  };
}

/** Một dòng danh sách doanh nghiệp. */
function toListItem(tenant: MockTenant): TenantListItem {
  const pkg = packageById('EP-03-08', tenant.packageId);
  const usage = usageOf(tenant);
  return {
    id: tenant.id,
    tenantCode: tenant.code,
    tenantName: tenant.name,
    status: tenant.status,
    package: { id: pkg.id, packageName: pkg.packageName },
    effectiveDate: tenant.effectiveDate,
    expireDate: tenant.expireDate,
    schemaVersion: tenant.schemaVersion,
    provisionError: tenant.provisionError,
    userCount: usage ? usage.userCount : null,
    maxUsers: pkg.maxUsers,
  };
}

/**
 * Mức ưu tiên "cần can thiệp" của danh sách doanh nghiệp — số nhỏ lên trước: khởi tạo lỗi · hết hạn · vượt hạn mức người dùng ·
 * sắp hết hạn (≤ 30 ngày) · còn lại.
 */
function attentionRank(item: TenantListItem): number {
  if (item.status === 'PROVISION_FAILED') return 0;
  const isExpired = item.status === 'EXPIRED' || (item.status === 'ACTIVE' && item.expireDate < today());
  if (isExpired) return 1;
  const overUsers = item.maxUsers !== null && item.userCount !== null && item.userCount > item.maxUsers;
  if (overUsers) return 2;
  if (item.status === 'ACTIVE' && item.expireDate <= addDays(today(), 30)) return 3;
  return 4;
}

/**
 * Các bước để hiện khi tenant chưa có tiến trình lưu (tenant seed sẵn): đã khởi tạo xong thì mọi bước xong; khởi tạo lỗi thì
 * dựng lại từ tên bước ở đầu `provisionError`; còn lại là chưa chạy.
 */
function seededSteps(tenant: MockTenant): MockProvisionStep[] {
  if (tenant.schemaVersion) {
    return PROVISION_STEPS.map((name) => ({ name, state: 'DONE', durationMs: null }));
  }
  const failedName = tenant.provisionError?.split(':')[0] ?? '';
  const failedIndex = PROVISION_STEPS.indexOf(failedName as (typeof PROVISION_STEPS)[number]);
  if (tenant.status !== 'PROVISION_FAILED' || failedIndex < 0) {
    return PROVISION_STEPS.map((name) => ({ name, state: 'PENDING', durationMs: null }));
  }
  return PROVISION_STEPS.map((name, index) => ({ name, state: rebuiltStepState(index, failedIndex), durationMs: null }));
}

/** Tiến trình khởi tạo, đúng hình dạng máy chủ trả. */
function toProgress(tenant: MockTenant): ProvisionProgress {
  const steps = tenant.provision?.steps ?? seededSteps(tenant);
  return {
    status: tenant.status,
    steps: steps.map((step, index) => ({ no: index + 1, name: step.name, state: step.state, durationMs: step.durationMs })),
    error: tenant.provisionError,
  };
}

/** Mức sử dụng của một tháng, đúng hình dạng máy chủ trả. */
function toUsage(tenant: MockTenant, month: string): TenantUsage {
  const usage = usageOf(tenant, month);
  if (!usage) {
    return { periodMonth: month, updatedAt: null, metrics: null };
  }
  const pkg = packageById('EP-03-19', tenant.packageId);
  return { periodMonth: month, updatedAt: usage.updatedAt, metrics: usageMetricsOf(pkg, usage) };
}

/** Hoá đơn chưa huỷ của một kỳ (mỗi kỳ tối đa một); `null` khi kỳ còn lập được hoá đơn. */
function invoiceRefOf(subscriptionId: number): InvoiceRef | null {
  const invoice = getDb().master.invoices.find((item) => item.subscriptionId === subscriptionId && item.status !== 'CANCELLED');
  return invoice ? { id: invoice.id, invoiceNo: invoice.invoiceNo, status: invoice.status } : null;
}

/** Các kỳ hợp đồng của tenant, mới nhất trước; số thứ tự kỳ đếm theo thời điểm tạo. */
function subscriptionsOf(tenant: MockTenant): Subscription[] {
  const rows = getDb().master.subscriptions.filter((item) => item.tenantId === tenant.id);
  const byCreation = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  const numberOf = new Map(byCreation.map((row, index) => [row.id, index + 1]));
  return rows
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.id - a.id)
    .map((row) => {
      const pkg = packageById('EP-03-20', row.packageId);
      return {
        id: row.id,
        no: numberOf.get(row.id) ?? 0,
        package: { id: pkg.id, packageName: pkg.packageName },
        startDate: row.startDate,
        endDate: row.endDate,
        price: row.price,
        status: row.status,
        note: row.note,
        invoice: invoiceRefOf(row.id),
      };
    });
}

/** Kỳ "hiện hành" để tính kỳ kế tiếp: kỳ chưa huỷ có ngày kết thúc muộn nhất. */
function latestPeriod(tenant: MockTenant): MockSubscription | undefined {
  return getDb()
    .master.subscriptions.filter((item) => item.tenantId === tenant.id && item.status !== 'CANCELLED')
    .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
}

/** Kỳ đang chạy của tenant: kỳ chưa huỷ chứa ngày hôm nay. */
function runningPeriod(tenant: MockTenant): MockSubscription | undefined {
  const day = today();
  return getDb().master.subscriptions.find(
    (item) => item.tenantId === tenant.id && item.status !== 'CANCELLED' && item.startDate <= day && item.endDate >= day,
  );
}

/** Ghi nhật ký nền tảng cho một thao tác trên tenant. */
function audit(admin: MockSystemAdmin, action: PlatformAuditAction, tenant: MockTenant, detail: string | null = null): void {
  recordPlatformAudit(getDb().master, { actorAdminId: admin.id, tenantId: tenant.id, action, targetType: 'TENANT', targetId: tenant.code, detail });
}

/** Bắt đầu lại khởi tạo cho tenant đang `PROVISION_FAILED`, từ bước `fromIndex`. */
function restartProvision(tenant: MockTenant, fromIndex: number): void {
  const run = tenant.provision;
  startProvision(tenant, {
    fromIndex,
    adminUsername: run?.adminUsername ?? 'admin',
    adminFullName: run?.adminFullName ?? 'Quản trị doanh nghiệp',
    firstRun: false,
  });
}

/** Trạng thái của bước `index` khi dựng lại tiến trình đã hỏng ở bước `failedIndex`. */
function rebuiltStepState(index: number, failedIndex: number): 'DONE' | 'FAILED' | 'PENDING' {
  if (index < failedIndex) return 'DONE';
  if (index === failedIndex) return 'FAILED';
  return 'PENDING';
}

/** Bước lỗi của lần khởi tạo trước; tenant seed sẵn không có tiến trình thì đọc tên bước ở đầu `provisionError`. */
function failedStepIndex(tenant: MockTenant): number {
  const fromRun = tenant.provision?.steps.findIndex((step) => step.state === 'FAILED') ?? -1;
  if (fromRun >= 0) return fromRun;
  const stepName = tenant.provisionError?.split(':')[0] ?? '';
  const fromError = PROVISION_STEPS.indexOf(stepName as (typeof PROVISION_STEPS)[number]);
  if (fromError < 0) return 0;
  // Tenant seed sẵn: dựng lại tiến trình với các bước trước bước lỗi coi như đã xong
  tenant.provision = {
    startedAt: Date.now(),
    startIndex: 0,
    steps: PROVISION_STEPS.map((name, index) => ({
      name,
      state: rebuiltStepState(index, fromError),
      durationMs: null,
    })),
    failAt: null,
    adminUsername: 'admin',
    adminFullName: 'Quản trị doanh nghiệp',
  };
  return fromError;
}

/** Bộ điều hợp mock của cổng tenant. */
export const tenantMockApi: TenantApi = {
  async listTenants({ status, packageId, expireBefore, q, sort, ...page }) {
    await delay();
    requireSystemAdmin('EP-03-08');
    advanceAll();
    const rows = getDb()
      .master.tenants.filter((tenant) => !status?.length || status.includes(tenant.status))
      .filter((tenant) => !packageId?.length || packageId.includes(tenant.packageId))
      .filter((tenant) => !expireBefore || tenant.expireDate < expireBefore)
      .filter((tenant) => matchesQuery(q, tenant.code, tenant.name))
      .map(toListItem);
    if (!sort?.length) {
      rows.sort((a, b) => attentionRank(a) - attentionRank(b) || b.id - a.id);
    }
    const getters = {
      tenantCode: (row: TenantListItem) => row.tenantCode,
      expireDate: (row: TenantListItem) => row.expireDate,
      createdAt: (row: TenantListItem) => row.id,
    };
    return paginate('EP-03-08', rows, { ...page, sort }, getters, null);
  },

  async checkTenantCode(code) {
    await delay();
    requireSystemAdmin('EP-03-09');
    const normalized = code.trim();
    if (!TENANT_CODE_PATTERN.test(normalized)) return { code: normalized, available: false, reason: 'INVALID_FORMAT' };
    if (RESERVED_CODES.includes(normalized)) return { code: normalized, available: false, reason: 'RESERVED' };
    const taken = getDb().master.tenants.some((tenant) => tenant.code === normalized);
    return { code: normalized, available: !taken, reason: taken ? 'TAKEN' : null };
  },

  async createTenant(input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-10');
    const master = getDb().master;
    const code = input.tenantCode.trim();
    // Kiểm mã TRƯỚC khi cấp phát bất cứ thứ gì
    if (!TENANT_CODE_PATTERN.test(code)) failField('EP-03-10', 'tenantCode');
    const duplicated = RESERVED_CODES.includes(code) || master.tenants.some((tenant) => tenant.code === code);
    if (duplicated) {
      fail('EP-03-10', 400, 'MSG-63', { params: { ma: code }, fields: [{ key: 'tenantCode', message: '' }] });
    }
    if (!master.packages.some((item) => item.isActive)) {
      fail('EP-03-10', 422, 'MSG-62');
    }
    const pkg = packageById('EP-03-10', input.packageId);
    if (!pkg.isActive) failField('EP-03-10', 'packageId');
    validateInfo('EP-03-10', input);
    const latestEffective = addDays(today(), MAX_EFFECTIVE_DAYS_AHEAD);
    if (input.effectiveDate < today() || input.effectiveDate > latestEffective) failField('EP-03-10', 'effectiveDate');
    if (!/^[a-zA-Z0-9._-]{3,50}$/.test(input.adminUsername)) failField('EP-03-10', 'adminUsername');

    master.seq.tenant += 1;
    const tenant: MockTenant = {
      id: master.seq.tenant,
      code,
      name: input.tenantName.trim(),
      taxCode: input.taxCode || null,
      adminEmail: input.adminEmail.trim().toLowerCase(),
      phone: input.phone || null,
      address: input.address || null,
      defaultLanguage: input.defaultLanguage,
      status: 'PENDING',
      packageId: pkg.id,
      effectiveDate: input.effectiveDate,
      expireDate: endAfterMonths(input.effectiveDate, pkg.durationMonths),
      ...connectionOf(code),
      schemaVersion: null,
      provisionError: null,
      provision: null,
      terminatedAt: null,
      dataDeletedAt: null,
      unreachable: false,
      createdAt: new Date().toISOString(),
    };
    master.tenants.push(tenant);
    master.seq.subscription += 1;
    master.subscriptions.push({
      id: master.seq.subscription,
      tenantId: tenant.id,
      packageId: pkg.id,
      startDate: tenant.effectiveDate,
      endDate: tenant.expireDate,
      price: pkg.price,
      status: 'PENDING',
      note: 'Kỳ đầu',
      createdAt: tenant.createdAt,
    });
    startProvision(tenant, { fromIndex: 0, adminUsername: input.adminUsername, adminFullName: input.adminFullName, firstRun: true });
    audit(admin, 'TENANT_CREATE', tenant);
    saveDb();
    // Trả 202 ngay — sáu bước chạy nền, giao diện hỏi tiến trình
    return { id: tenant.id, tenantCode: tenant.code, status: 'PENDING' };
  },

  async getTenant(id) {
    await delay();
    requireSystemAdmin('EP-03-11');
    advanceAll();
    const tenant = tenantById('EP-03-11', id);
    const usageRows = getDb().master.usages.filter((usage) => usage.tenantId === tenant.id);
    const totalTickets = usageRows.reduce((sum, usage) => sum + usage.ticketCount, 0);
    const detail: TenantDetail = {
      info: toInfo(tenant),
      connection: {
        host: tenant.dbHost,
        port: tenant.dbPort,
        dbName: tenant.dbName,
        dbUser: tenant.dbUser,
        schemaVersion: tenant.schemaVersion,
        latestSchemaVersion: LATEST_SCHEMA_VERSION,
      },
      subscriptions: subscriptionsOf(tenant).slice(0, RECENT_LIMIT),
      invoices: getDb()
        .master.invoices.filter((invoice) => invoice.tenantId === tenant.id)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.id - a.id)
        .slice(0, RECENT_LIMIT)
        .map((invoice) => toInvoiceBrief(getDb().master, invoice)),
      usage: toUsage(tenant, currentMonth()),
      dataSummary: {
        userCount: tenantDbOf(tenant.code)?.users.length ?? 0,
        ticketCount: totalTickets,
        documentCount: tenantDbOf(tenant.code)?.knowledgeDocuments.length ?? 0,
      },
    };
    saveDb();
    return detail;
  },

  async updateTenant(id, input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-12');
    const tenant = tenantById('EP-03-12', id);
    validateInfo('EP-03-12', input);
    tenant.name = input.tenantName.trim();
    tenant.taxCode = input.taxCode || null;
    tenant.adminEmail = input.adminEmail.trim().toLowerCase();
    tenant.phone = input.phone || null;
    tenant.address = input.address || null;
    tenant.defaultLanguage = input.defaultLanguage;
    audit(admin, 'TENANT_UPDATE', tenant);
    saveDb();
    return toInfo(tenant);
  },

  async getProvisioning(id) {
    await delay();
    requireSystemAdmin('EP-03-13');
    advanceAll();
    const tenant = tenantById('EP-03-13', id);
    saveDb();
    return toProgress(tenant);
  },

  async retryProvision(id) {
    await delay();
    const admin = requireSystemAdmin('EP-03-14');
    const tenant = tenantById('EP-03-14', id);
    if (tenant.status !== 'PROVISION_FAILED') failWrongStatus('EP-03-14', tenant);
    // Chạy tiếp từ bước lỗi — các bước đã xong không làm lại
    restartProvision(tenant, failedStepIndex(tenant));
    audit(admin, 'TENANT_PROVISION_RETRY', tenant);
    saveDb();
    return toProgress(tenant);
  },

  async resetProvision(id, confirmCode) {
    await delay();
    const admin = requireSystemAdmin('EP-03-15');
    const tenant = tenantById('EP-03-15', id);
    if (confirmCode !== tenant.code) failField('EP-03-15', 'confirmCode');
    if (tenant.status !== 'PROVISION_FAILED') failWrongStatus('EP-03-15', tenant);
    // Xoá vùng dữ liệu dở dang rồi chạy lại từ bước 1
    delete getDb().tenantDbs[tenant.code];
    // Gọi để tenant seed sẵn (chưa có tiến trình lưu) có tiến trình trước khi chạy lại từ đầu
    failedStepIndex(tenant);
    restartProvision(tenant, 0);
    audit(admin, 'TENANT_PROVISION_RESET', tenant);
    saveDb();
    return toProgress(tenant);
  },

  async changeTenantStatus(id, change) {
    await delay();
    const admin = requireSystemAdmin('EP-03-16');
    const tenant = tenantById('EP-03-16', id);
    const { targetStatus } = change;
    const allowed =
      (targetStatus === 'SUSPENDED' && tenant.status === 'ACTIVE') ||
      (targetStatus === 'ACTIVE' && tenant.status === 'SUSPENDED') ||
      (targetStatus === 'TERMINATED' && ['ACTIVE', 'SUSPENDED', 'EXPIRED'].includes(tenant.status));
    if (!allowed) failWrongStatus('EP-03-16', tenant);

    // Mở khoá không bắt buộc lý do; có nhập thì vẫn phải đúng độ dài
    const needsReason = targetStatus !== 'ACTIVE' || Boolean(change.reason?.trim());
    const reason = needsReason ? requireReason('EP-03-16', change.reason) : null;
    if (targetStatus === 'TERMINATED' && change.confirmCode !== tenant.code) failField('EP-03-16', 'confirmCode');

    const actionByTarget = { SUSPENDED: 'TENANT_SUSPEND', ACTIVE: 'TENANT_RESUME', TERMINATED: 'TENANT_TERMINATE' } as const;
    tenant.status = targetStatus;
    if (targetStatus === 'TERMINATED') {
      tenant.terminatedAt = new Date().toISOString();
    }
    audit(admin, actionByTarget[targetStatus], tenant, reason);
    saveDb();
    return toInfo(tenant);
  },

  async deleteTenantData(id, input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-17');
    const tenant = tenantById('EP-03-17', id);
    if (tenant.status !== 'TERMINATED' || !tenant.terminatedAt || tenant.dataDeletedAt) failWrongStatus('EP-03-17', tenant);
    const earliest = new Date(Date.parse(tenant.terminatedAt) + RETENTION_DAYS * DAY_MS).toISOString();
    if (new Date().toISOString() < earliest) {
      fail('EP-03-17', 422, 'MSG-65', { params: { ngayChamDut: displayDay(tenant.terminatedAt), ngay: displayDay(earliest) } });
    }
    if (input.confirmCode !== tenant.code) failField('EP-03-17', 'confirmCode');
    const reason = requireReason('EP-03-17', input.reason);
    delete getDb().tenantDbs[tenant.code];
    tenant.dataDeletedAt = new Date().toISOString();
    // Dòng DATA_DELETE không bao giờ bị dọn
    audit(admin, 'DATA_DELETE', tenant, reason);
    saveDb();
  },

  async testConnection(id) {
    await delay();
    requireSystemAdmin('EP-03-18');
    const tenant = tenantById('EP-03-18', id);
    const reachable = !tenant.unreachable && Boolean(tenantDbOf(tenant.code));
    if (!reachable) {
      return { reachable: false, hint: 'Kiểm tra máy chủ cơ sở dữ liệu và cổng kết nối.' };
    }
    return { reachable: true, latencyMs: 8 + (tenant.id % 9) * 2 };
  },

  async getTenantUsage(id, month) {
    await delay();
    requireSystemAdmin('EP-03-19');
    if (!/^\d{4}-\d{2}$/.test(month)) failField('EP-03-19', 'month');
    return toUsage(tenantById('EP-03-19', id), month);
  },

  async listSubscriptions(id) {
    await delay();
    requireSystemAdmin('EP-03-20');
    return subscriptionsOf(tenantById('EP-03-20', id));
  },

  async createSubscription(id, input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-21');
    const master = getDb().master;
    const tenant = tenantById('EP-03-21', id);
    if (!['ACTIVE', 'SUSPENDED', 'EXPIRED'].includes(tenant.status)) failWrongStatus('EP-03-21', tenant);
    const currentPkg = packageById('EP-03-21', tenant.packageId);
    const latest = latestPeriod(tenant);
    const nextStart = latest ? addDays(latest.endDate, 1) : today();
    const note = input.note?.trim() || null;
    if (note && note.length > REASON_MAX) failField('EP-03-21', 'note');

    let row: Omit<MockSubscription, 'id' | 'createdAt'>;
    // Kỳ bị thay bằng kỳ nâng gói — chỉ đánh dấu huỷ sau khi qua mọi bước kiểm, để lần gọi lỗi không đổi dữ liệu
    let replaced: MockSubscription | undefined;
    if (input.kind === 'RENEW') {
      const cycles = input.cycles ?? 1;
      if (!Number.isInteger(cycles) || cycles < 1 || cycles > MAX_CYCLES) failField('EP-03-21', 'cycles');
      // Gia hạn cùng gói — kỳ nối tiếp, tiền = giá gói × số chu kỳ
      row = {
        tenantId: tenant.id,
        packageId: currentPkg.id,
        startDate: nextStart,
        endDate: endAfterMonths(nextStart, cycles * currentPkg.durationMonths),
        price: input.price ?? currentPkg.price * cycles,
        status: 'PENDING',
        note,
      };
    } else {
      const newPkg = packageById('EP-03-21', input.packageId ?? 0);
      if (!newPkg.isActive || newPkg.id === currentPkg.id) failField('EP-03-21', 'packageId');
      const exceeded = exceededQuotas(usageOf(tenant), newPkg);
      if (exceeded.length > 0 && input.acknowledgeOverLimit !== true) failField('EP-03-21', 'acknowledgeOverLimit');

      const running = runningPeriod(tenant);
      if (newPkg.price > currentPkg.price && running) {
        // Nâng gói giữa kỳ — từ hôm nay tới hết kỳ đang chạy, tiền chênh lệch theo số ngày còn lại.
        // Kỳ đã gia hạn trước (chưa tới) giữ nguyên gói đã mua.
        const remainingDays = daysBetweenInclusive(today(), running.endDate);
        const periodDays = daysBetweenInclusive(running.startDate, running.endDate);
        const difference = Math.round(((newPkg.price - currentPkg.price) * remainingDays) / periodDays);
        replaced = running;
        row = { tenantId: tenant.id, packageId: newPkg.id, startDate: today(), endDate: running.endDate, price: input.price ?? difference, status: 'PENDING', note };
      } else {
        // Hạ gói — áp dụng từ kỳ kế tiếp, không hoàn tiền
        row = {
          tenantId: tenant.id,
          packageId: newPkg.id,
          startDate: nextStart,
          endDate: endAfterMonths(nextStart, newPkg.durationMonths),
          price: input.price ?? newPkg.price,
          status: 'PENDING',
          note,
        };
      }
    }

    if (row.price < 0) failField('EP-03-21', 'price');
    const overlapping = master.subscriptions.find(
      (item) =>
        item !== replaced &&
        item.tenantId === tenant.id &&
        item.status !== 'CANCELLED' &&
        item.endDate >= row.startDate &&
        item.startDate <= row.endDate,
    );
    if (overlapping) {
      fail('EP-03-21', 400, 'MSG-66', {
        params: { tuNgay: displayDay(overlapping.startDate), denNgay: displayDay(overlapping.endDate) },
        fields: [{ key: 'startDate', message: '' }],
      });
    }
    if (replaced) replaced.status = 'CANCELLED';
    master.seq.subscription += 1;
    const created: MockSubscription = { ...row, id: master.seq.subscription, createdAt: new Date().toISOString() };
    master.subscriptions.push(created);
    audit(admin, 'PACKAGE_CHANGE', tenant, `${input.kind} → kỳ ${created.startDate} – ${created.endDate}`);
    saveDb();
    const view = subscriptionsOf(tenant).find((item) => item.id === created.id);
    if (!view) {
      throw new Error(`Không tìm lại được kỳ hợp đồng ${created.id} vừa tạo`);
    }
    return view;
  },

  async checkPackageFit(id, packageId) {
    await delay();
    requireSystemAdmin('EP-03-22');
    const tenant = tenantById('EP-03-22', id);
    const exceeded = exceededQuotas(usageOf(tenant), packageById('EP-03-22', packageId));
    return { fits: exceeded.length === 0, exceeded };
  },
};
