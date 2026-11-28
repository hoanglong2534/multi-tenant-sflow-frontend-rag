/** Bộ điều hợp MOCK của cổng phiên — cùng giao diện SessionApi với bản HTTP, cùng mã lỗi như máy chủ thật. */
import type { SessionApi } from '@/lib/api/sessionApi';
import type { ActingFor, PlatformMeResponse, TenantMeResponse } from '@/types/session';

import { recordAudit, recordPlatformAudit } from './audit';
import { getDb, saveDb } from './db';
import { resolveAvatarUrl, resolveLogoUrl } from './imageStore';
import { delegationStateOf } from './engine/delegations';
import type { TenantDb } from './model';
import { delay, fail, requireClaims, today } from './mockServer';
import { isTenantAdmin, permissionsOf } from './rbac';
import { tenantDisplayName, tenantModules, tenantSession } from './tenantContext';

/** Uỷ quyền người khác giao cho người này đang có hiệu lực hôm nay. */
function actingForOf(db: TenantDb, userId: number): ActingFor[] {
  return db.approvalDelegations
    .filter((delegation) => delegation.toUserId === userId && delegationStateOf(delegation, today()) === 'ACTIVE')
    .map((delegation) => ({ fullName: db.users.find((user) => user.id === delegation.fromUserId)?.fullName ?? '', toDate: delegation.toDate }));
}

/** Ghi LOGOUT vào nhật ký nền tảng cho System Admin đang đăng xuất; phiên đã hỏng thì bỏ qua, đăng xuất vẫn xong. */
function logoutPlatform(): void {
  const claims = requireClaims('EP-04-02', 'PLATFORM');
  const master = getDb().master;
  const admin = master.systemAdmins.find((candidate) => String(candidate.id) === claims.sub);
  if (!admin) return;
  recordPlatformAudit(master, { actorAdminId: admin.id, tenantId: null, action: 'LOGOUT', targetType: 'SYSTEM_ADMIN', targetId: admin.username });
  saveDb();
}

/** Bộ điều hợp mock của cổng phiên — thông tin phiên, đăng xuất, đổi ngôn ngữ, xác nhận thông báo quyền riêng tư. */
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
    const permissions = permissionsOf(db, user);
    const me: TenantMeResponse = {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        avatarUrl: resolveAvatarUrl(tenant.code, user.id, user.avatarUrl),
        language: user.language,
        departmentId: user.departmentId,
        positionId: user.positionId,
      },
      tenant: {
        code: tenant.code,
        displayName: tenantDisplayName(tenant),
        logoUrl: resolveLogoUrl(tenant.code, db.settings.logoUrl),
        primaryColor: db.settings.primaryColor,
      },
      permissions,
      isTenantAdmin: isTenantAdmin(db, user),
      // Đơn vị người này đang làm trưởng — vị trí quản lý trong cây tổ chức, không phụ thuộc vai trò
      managedDepartmentIds: db.departments.filter((department) => department.managerId === user.id).map((department) => department.id),
      actingFor: actingForOf(db, user.id),
      modules: tenantModules(tenant),
      mustChangePassword: user.mustChangePassword,
      privacyNoticeRequired: user.privacyAckAt === null,
    };
    return me;
  },

  async logout(scope) {
    await delay();
    // Ghi LOGOUT vào nhật ký của đúng khu: doanh nghiệp → nhật ký doanh nghiệp, nền tảng → nhật ký nền tảng
    if (scope !== 'TENANT') {
      logoutPlatform();
      return;
    }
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
    // Khi còn phải đổi mật khẩu, mọi điểm cuối bị chặn trừ đăng xuất, đổi mật khẩu và lấy thông tin phiên
    if (user.mustChangePassword) fail('EP-04-21', 403, 'MSG-30');
    // Ghi MỘT lần — gọi lại không đổi mốc
    user.privacyAckAt ??= new Date().toISOString();
    saveDb();
  },
};
