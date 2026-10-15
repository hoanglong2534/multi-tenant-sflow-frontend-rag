/**
 * Bộ điều hợp MOCK của cổng gói dịch vụ — cùng giao diện PackageApi, cùng hành vi 07 §7.1:
 * mã gói duy nhất (MSG-61) và khoá sau lần lưu đầu · xoá gói còn hợp đồng → 422 MSG-60 (BR-03) · giảm hạn mức làm tenant
 * vượt mà chưa xác nhận → 400 (tinh thần BR-08) · bật trợ lý ảo mà số lượt hoặc trần số đoạn = 0 → 400.
 */
import type { PackageApi } from '@/features/platform/api/packageApi';
import type { LimitImpactRow, PackageInput, ServicePackage } from '@/features/platform/types/package';

import { recordPlatformAudit } from './audit';
import { getDb, saveDb, type MockPackage } from './db';
import { delay, fail } from './mockServer';
import { exceededQuotas, packageById, requireSystemAdmin, usageOf } from './platformContext';
import { matchesQuery, paginate } from './query';

/** Đổi một dòng bảng thành dòng phản hồi, kèm hai số đếm dẫn xuất. */
function toPackage(row: MockPackage): ServicePackage {
  const master = getDb().master;
  return {
    ...row,
    activeSubscriptionCount: master.subscriptions.filter((item) => item.packageId === row.id).length,
    tenantCount: master.tenants.filter((tenant) => tenant.packageId === row.id).length,
  };
}

/** Kiểm ràng buộc liên trường của thân yêu cầu; sai → 400 MSG-58 chỉ đúng ô. */
function validateInput(endpoint: `EP-${string}`, input: PackageInput): void {
  const aiOn = input.features.ai;
  const aiCallsZero = input.maxAiCallsPerMonth === 0;
  const chunksZero = input.maxKnowledgeChunks === 0;
  if (aiOn && (aiCallsZero || chunksZero)) {
    const key = aiCallsZero ? 'maxAiCallsPerMonth' : 'maxKnowledgeChunks';
    fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
  }
}

/** Các tenant đang dùng gói sẽ vượt hạn mức nếu gói đổi sang `quotas`. */
function limitImpact(packageId: number, quotas: PackageInput | Record<string, number | null>): LimitImpactRow[] {
  const rows: LimitImpactRow[] = [];
  for (const tenant of getDb().master.tenants) {
    if (tenant.packageId !== packageId || tenant.status === 'TERMINATED') continue;
    for (const item of exceededQuotas(usageOf(tenant), quotas as PackageInput)) {
      rows.push({ tenantCode: tenant.code, tenantName: tenant.name, limit: item.limit, current: item.used, newLimit: item.newLimit });
    }
  }
  return rows;
}

/** Bộ điều hợp mock của cổng gói dịch vụ. */
export const packageMockApi: PackageApi = {
  async listPackages({ active, q, ...page }) {
    await delay();
    requireSystemAdmin('EP-03-01');
    const rows = getDb()
      .master.packages.filter((item) => active === undefined || item.isActive === active)
      .filter((item) => matchesQuery(q, item.packageCode, item.packageName))
      .map(toPackage);
    const getters = {
      packageCode: (row: ServicePackage) => row.packageCode,
      price: (row: ServicePackage) => row.price,
      createdAt: (row: ServicePackage) => row.createdAt,
    };
    return paginate('EP-03-01', rows, page, getters, 'price,asc');
  },

  async getPackage(id) {
    await delay();
    requireSystemAdmin('EP-03-02');
    return toPackage(packageById('EP-03-02', id));
  },

  async createPackage(input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-03');
    validateInput('EP-03-03', input);
    const master = getDb().master;
    const code = input.packageCode.trim().toUpperCase();
    if (master.packages.some((item) => item.packageCode === code)) {
      fail('EP-03-03', 400, 'MSG-61', { params: { giaTri: code }, fields: [{ key: 'packageCode', message: '' }] });
    }
    master.seq.package += 1;
    const { acknowledgeOverLimit: _ignored, ...fields } = input;
    const row: MockPackage = { ...fields, id: master.seq.package, packageCode: code, createdAt: new Date().toISOString() };
    master.packages.push(row);
    recordPlatformAudit(master, { actorAdminId: admin.id, tenantId: null, action: 'PACKAGE_CREATE', targetType: 'PACKAGE', targetId: code });
    saveDb();
    return toPackage(row);
  },

  async updatePackage(id, input) {
    await delay();
    const admin = requireSystemAdmin('EP-03-04');
    validateInput('EP-03-04', input);
    const row = packageById('EP-03-04', id);
    const impact = limitImpact(id, input);
    if (impact.length > 0 && input.acknowledgeOverLimit !== true) {
      const fields = [...new Set(impact.map((item) => item.limit))].map((key) => ({ key, message: '' }));
      fail('EP-03-04', 400, 'MSG-58', { params: { n: fields.length }, fields });
    }
    // Mã gói không sửa được sau lần lưu đầu — bỏ qua giá trị gửi lên (07 §7.1)
    const { acknowledgeOverLimit: _ignored, packageCode: _code, ...fields } = input;
    Object.assign(row, fields);
    recordPlatformAudit(getDb().master, { actorAdminId: admin.id, tenantId: null, action: 'PACKAGE_UPDATE', targetType: 'PACKAGE', targetId: row.packageCode });
    saveDb();
    return toPackage(row);
  },

  async setPackageActive(id, isActive) {
    await delay();
    requireSystemAdmin('EP-03-05');
    const row = packageById('EP-03-05', id);
    row.isActive = isActive;
    saveDb();
    return toPackage(row);
  },

  async deletePackage(id) {
    await delay();
    requireSystemAdmin('EP-03-06');
    const row = packageById('EP-03-06', id);
    const master = getDb().master;
    const references = master.subscriptions.filter((item) => item.packageId === id).length;
    const inUse = master.tenants.some((tenant) => tenant.packageId === id);
    if (references > 0 || inUse) {
      fail('EP-03-06', 422, 'MSG-60', { params: { tenGoi: row.packageName, n: references } });
    }
    master.packages = master.packages.filter((item) => item.id !== id);
    saveDb();
  },

  async previewLimitImpact(id, quotas) {
    await delay();
    requireSystemAdmin('EP-03-07');
    packageById('EP-03-07', id);
    return limitImpact(id, quotas);
  },
};
