/**
 * Kiểm quyền của "máy chủ mock" — như `@PreAuthorize` + bộ lọc mô-đun của máy chủ thật:
 * kiểm mô-đun trước quyền; thiếu quyền → 403 "không đủ quyền", mô-đun ngoài gói → 403 "mô-đun ngoài gói".
 * Tập quyền tra từ vùng dữ liệu của doanh nghiệp ở MỖI lời gọi, không từ mã đăng nhập.
 */
import type { ModuleCode } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import type { EndpointCode } from '@/lib/api/envelope';

import type { MockTenant, MockUser, TenantDb } from './model';
import { fail } from './mockServer';
import { isTenantAdmin, permissionsOf } from './rbac';
import { tenantModules } from './tenantContext';

/** Chặn bằng 403 "mô-đun ngoài gói" khi gói dịch vụ của doanh nghiệp không bật mô-đun này. */
export function requireModule(endpoint: EndpointCode, tenant: MockTenant, module: ModuleCode): void {
  if (!tenantModules(tenant)[module]) {
    fail(endpoint, 403, 'MSG-31');
  }
}

/** Chặn bằng 403 "không đủ quyền" khi người dùng không có ít nhất một trong các quyền được liệt kê. */
export function requirePermission(endpoint: EndpointCode, db: TenantDb, user: MockUser, ...anyOf: PermissionCode[]): void {
  const granted = permissionsOf(db, user);
  const hasOne = anyOf.some((code) => granted.includes(code));
  if (!hasOne) {
    fail(endpoint, 403, 'MSG-30');
  }
}

/**
 * Chặn bằng 403 "không đủ quyền" khi người dùng không giữ vai trò hệ thống Quản trị doanh nghiệp — điều kiện của các điểm
 * cuối hợp đồng và hoá đơn phía doanh nghiệp, vốn không gắn mã quyền nào trong 37 quyền.
 */
export function requireTenantAdmin(endpoint: EndpointCode, db: TenantDb, user: MockUser): void {
  if (!isTenantAdmin(db, user)) {
    fail(endpoint, 403, 'MSG-30');
  }
}
