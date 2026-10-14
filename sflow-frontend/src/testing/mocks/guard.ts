/**
 * Kiểm quyền của "máy chủ mock" — như `@PreAuthorize` + bộ lọc mô-đun của máy chủ thật (04 §5.5, 07 §1.11):
 * mô-đun kiểm trước quyền; thiếu quyền → 403 MSG-30, mô-đun ngoài gói → 403 MSG-31.
 * Tập quyền tra từ vùng dữ liệu của tenant ở MỖI lời gọi, không từ mã thông báo (CH-13).
 */
import type { ModuleCode } from '@/config/modules';
import type { PermissionCode } from '@/config/permissions';
import type { EndpointCode } from '@/lib/api/envelope';

import { permissionsOf } from './db';
import type { MockTenant, MockUser } from './model';
import { fail } from './mockServer';
import { tenantModules } from './tenantContext';

/** Chặn bằng 403 MSG-31 khi gói dịch vụ của tenant không bật mô-đun này. */
export function requireModule(endpoint: EndpointCode, tenant: MockTenant, module: ModuleCode): void {
  if (!tenantModules(tenant)[module]) {
    fail(endpoint, 403, 'MSG-31');
  }
}

/** Chặn bằng 403 MSG-30 khi người dùng không có ít nhất một trong các quyền được liệt kê. */
export function requirePermission(endpoint: EndpointCode, user: MockUser, ...anyOf: PermissionCode[]): void {
  const granted = permissionsOf(user);
  const hasOne = anyOf.some((code) => granted.includes(code));
  if (!hasOne) {
    fail(endpoint, 403, 'MSG-30');
  }
}
