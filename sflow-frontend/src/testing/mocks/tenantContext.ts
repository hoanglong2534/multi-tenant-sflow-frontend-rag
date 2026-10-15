/**
 * Như TenantFilter + bộ định tuyến CSDL của máy chủ thật: doanh nghiệp lấy từ claim `tenant` của mã đăng nhập, KHÔNG từ
 * đường dẫn, rồi mở đúng vùng dữ liệu của doanh nghiệp đó. Mọi bộ mock khu doanh nghiệp đi qua `tenantSession()` và chỉ
 * đọc/ghi `db` nó trả về — không bộ mock nào duyệt qua vùng dữ liệu của doanh nghiệp khác.
 */
import type { ModuleFlags } from '@/config/modules';
import type { EndpointCode } from '@/lib/api/envelope';

import { getDb } from './db';
import type { MockPackage, MockTenant, MockUser, TenantDb } from './model';
import { displayDate, fail, requireClaims } from './mockServer';

/** Kết quả kiểm phiên tenant của một lời gọi. */
export interface TenantSession {
  /** Dòng Master của tenant trong mã thông báo. */
  tenant: MockTenant;
  /** Vùng dữ liệu của chính tenant đó — chỗ duy nhất bộ mock được đọc/ghi. */
  db: TenantDb;
  /** Người đang gọi. */
  user: MockUser;
}

/** Lấy vùng dữ liệu của một tenant. Chỉ nhóm trước đăng nhập (mã tenant trên đường dẫn) và `tenantSession` dùng. */
export function tenantDbOf(code: string): TenantDb | undefined {
  return getDb().tenantDbs[code];
}

/** Lấy dòng Master của một tenant theo mã. */
export function masterTenantOf(code: string): MockTenant | undefined {
  return getDb().master.tenants.find((tenant) => tenant.code === code);
}

/** Gói đang áp dụng của doanh nghiệp. Gói luôn tồn tại vì khoá ngoại `RESTRICT` không cho xoá gói đang dùng. */
export function packageOf(tenant: MockTenant): MockPackage {
  const found = getDb().master.packages.find((item) => item.id === tenant.packageId);
  if (!found) {
    throw new Error(`Dữ liệu mock hỏng: tenant ${tenant.code} trỏ tới gói ${tenant.packageId} không tồn tại`);
  }
  return found;
}

/** Mô-đun được bật của doanh nghiệp — lấy từ gói đang áp dụng. */
export function tenantModules(tenant: MockTenant): ModuleFlags {
  return packageOf(tenant).features;
}

/** Tên hiển thị của doanh nghiệp: `display_name` ở vùng dữ liệu doanh nghiệp, bỏ trống thì dùng tên pháp lý ở Master. */
export function tenantDisplayName(tenant: MockTenant): string {
  return tenantDbOf(tenant.code)?.settings.displayName ?? tenant.name;
}

/** Chặn lời gọi khi doanh nghiệp đã bị tạm khoá, hết hạn hoặc chấm dứt — kể cả khi trạng thái đổi giữa phiên. */
export function assertTenantActive(endpoint: EndpointCode, tenant: MockTenant): void {
  const name = tenantDisplayName(tenant);
  if (tenant.status === 'SUSPENDED') {
    fail(endpoint, 403, 'MSG-13', { params: { ten: name } });
  }
  if (tenant.status === 'EXPIRED') {
    fail(endpoint, 403, 'MSG-14', { params: { ten: name, ngay: displayDate(tenant.expireDate) } });
  }
  if (tenant.status === 'TERMINATED') {
    fail(endpoint, 403, 'MSG-15', { params: { ten: name } });
  }
}

/**
 * Kiểm phiên của một lời gọi phạm vi tenant theo thứ tự: mã thông báo hợp lệ → tenant còn hoạt động → người dùng còn
 * hoạt động. Trả về vùng dữ liệu của đúng tenant trong mã thông báo.
 */
export function tenantSession(endpoint: EndpointCode): TenantSession {
  const claims = requireClaims(endpoint, 'TENANT');
  const tenantCode = claims.tenant ?? '';
  const tenant = masterTenantOf(tenantCode);
  const db = tenantDbOf(tenantCode);
  const user = db?.users.find((candidate) => String(candidate.id) === claims.sub);
  if (!tenant || !db || !user) {
    fail(endpoint, 401, 'MSG-16');
  }
  assertTenantActive(endpoint, tenant);
  // Khoá tài khoản có hiệu lực ngay ở lượt gọi kế tiếp, không chờ mã đăng nhập hết hạn
  if (user.status !== 'ACTIVE') {
    fail(endpoint, 403, 'MSG-12');
  }
  return { tenant, db, user };
}
