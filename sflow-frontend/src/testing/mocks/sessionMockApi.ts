/** Bộ điều hợp MOCK của cổng phiên — cùng giao diện SessionApi với bản HTTP, cùng mã lỗi của 07 §9.4. */
import type { SessionApi } from '@/lib/api/sessionApi';
import type { PlatformMeResponse, TenantMeResponse } from '@/types/session';

import { recordAudit } from './audit';
import { getDb, permissionsOf, saveDb } from './db';
import { delay, fail, requireClaims } from './mockServer';
import { tenantDisplayName, tenantModules, tenantSession } from './tenantContext';

export const sessionMockApi: SessionApi = {
  async getPlatformMe() {
    await delay();
    const claims = requireClaims('EP-04-07', 'PLATFORM');
    const admin = getDb().master.systemAdmins.find((a) => String(a.id) === claims.sub);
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
    const { tenant, db, user } = tenantSession('EP-04-15');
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
        displayName: tenantDisplayName(tenant),
        logoUrl: db.settings.logoUrl,
        primaryColor: db.settings.primaryColor,
      },
      permissions,
      isTenantAdmin: user.roles.includes('TENANT_ADMIN'),
      managedDepartmentIds: user.roles.includes('MANAGER') && user.departmentId ? [user.departmentId] : [],
      modules: tenantModules(tenant),
      mustChangePassword: user.mustChangePassword,
      privacyNoticeRequired: user.privacyAckAt === null,
    };
    return me;
  },

  async logout(scope) {
    await delay();
    // EP-04-10 ghi LOGOUT vào nhật ký tenant (02 SCR-08 menu tài khoản). Phạm vi nền tảng ghi nhật ký nền tảng — lô L04
    if (scope !== 'TENANT') return;
    const { db, user } = tenantSession('EP-04-10');
    recordAudit(db, { actorUserId: user.id, action: 'LOGOUT' });
    saveDb();
  },

  async updateLanguage(language) {
    await delay();
    const { user } = tenantSession('EP-04-20');
    user.language = language;
    saveDb();
  },

  async acknowledgePrivacyNotice() {
    await delay();
    const { user } = tenantSession('EP-04-21');
    // Khi còn phải đổi mật khẩu, mọi điểm cuối trừ EP-04-10, 14, 15 bị chặn (07 EP-04-14)
    if (user.mustChangePassword) fail('EP-04-21', 403, 'MSG-30');
    // Ghi MỘT lần — gọi lại không đổi mốc (07 EP-04-21)
    user.privacyAckAt ??= new Date().toISOString();
    saveDb();
  },
};
