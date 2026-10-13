/** Bộ điều hợp MOCK của cổng phiên — cùng giao diện SessionApi với bản HTTP, cùng mã lỗi của 07 §9.4. */
import type { SessionApi } from '@/lib/api/sessionApi';
import type { PlatformMeResponse, TenantMeResponse } from '@/types/session';

import { getDb, permissionsOf, saveDb, type MockTenant } from './db';
import { delay, displayDate, fail, requireClaims } from './mockServer';

/** Như TenantFilter: tenant đổi trạng thái giữa phiên → chặn ở lượt gọi kế tiếp (04 §6.1.2) */
function assertTenantActive(endpoint: `EP-${string}`, tenant: MockTenant): void {
  const name = tenant.displayName ?? tenant.name;
  if (tenant.status === 'SUSPENDED') fail(endpoint, 403, 'MSG-13', { params: { ten: name } });
  if (tenant.status === 'EXPIRED') fail(endpoint, 403, 'MSG-14', { params: { ten: name, ngay: displayDate(tenant.expireDate) } });
  if (tenant.status === 'TERMINATED') fail(endpoint, 403, 'MSG-15', { params: { ten: name } });
}

function findSessionUser(endpoint: `EP-${string}`) {
  const claims = requireClaims(endpoint, 'TENANT');
  const db = getDb();
  const tenant = db.tenants.find((t) => t.code === claims.tenant);
  const user = db.users.find((u) => String(u.id) === claims.sub && u.tenantCode === claims.tenant);
  if (!tenant || !user) fail(endpoint, 401, 'MSG-16');
  assertTenantActive(endpoint, tenant);
  // Khoá tài khoản có hiệu lực ngay ở lượt gọi kế tiếp (FR-25, ADR-19)
  if (user.status !== 'ACTIVE') fail(endpoint, 403, 'MSG-12');
  return { tenant, user };
}

export const sessionMockApi: SessionApi = {
  async getPlatformMe() {
    await delay();
    const claims = requireClaims('EP-04-07', 'PLATFORM');
    const admin = getDb().systemAdmins.find((a) => String(a.id) === claims.sub);
    if (!admin) fail('EP-04-07', 401, 'MSG-16');
    if (admin.status !== 'ACTIVE') fail('EP-04-07', 403, 'MSG-12');
    const me: PlatformMeResponse = {
      id: admin.id,
      username: admin.username,
      fullName: admin.fullName,
      email: admin.email,
      scope: 'PLATFORM',
      mustChangePassword: admin.mustChangePassword,
    };
    return me;
  },

  async getTenantMe() {
    await delay();
    const { tenant, user } = findSessionUser('EP-04-15');
    const permissions = permissionsOf(user);
    const me: TenantMeResponse = {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        avatarUrl: null,
        language: user.language,
        departmentId: user.departmentId,
        positionId: null,
      },
      tenant: {
        code: tenant.code,
        displayName: tenant.displayName ?? tenant.name,
        logoUrl: tenant.logoUrl,
        primaryColor: tenant.primaryColor,
      },
      permissions,
      isTenantAdmin: user.roles.includes('TENANT_ADMIN'),
      managedDepartmentIds: user.roles.includes('MANAGER') && user.departmentId ? [user.departmentId] : [],
      modules: tenant.modules,
      mustChangePassword: user.mustChangePassword,
      privacyNoticeRequired: user.privacyAckAt === null,
    };
    return me;
  },

  async logout() {
    // Chỉ ghi nhật ký ở máy chủ thật — mock không có gì để làm
    await delay();
  },

  async updateLanguage(language) {
    await delay();
    const { user } = findSessionUser('EP-04-20');
    user.language = language;
    saveDb();
  },

  async acknowledgePrivacyNotice() {
    await delay();
    const { user } = findSessionUser('EP-04-21');
    // Khi còn phải đổi mật khẩu, mọi điểm cuối trừ EP-04-10, 14, 15 bị chặn (07 EP-04-14)
    if (user.mustChangePassword) fail('EP-04-21', 403, 'MSG-30');
    // Ghi MỘT lần — gọi lại không đổi mốc (07 EP-04-21)
    user.privacyAckAt ??= new Date().toISOString();
    saveDb();
  },
};
