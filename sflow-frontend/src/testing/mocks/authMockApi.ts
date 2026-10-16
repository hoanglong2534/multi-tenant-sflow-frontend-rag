/**
 * Bộ điều hợp MOCK của cổng xác thực — cùng giao diện AuthApi, cùng THỨ TỰ KIỂM khi đăng nhập doanh nghiệp như máy chủ thật:
 * tra doanh nghiệp → kết nối CSDL → tra tài khoản → khoá tạm → đối chiếu mật khẩu → CHỈ KHI ĐÚNG mới kiểm trạng thái
 * doanh nghiệp.
 *
 * Mã đặt lại mật khẩu mẫu (chỉ chế độ mock): `mock-valid-token` hợp lệ · `mock-expired-token` hết hạn ·
 * `mock-used-token` đã dùng · mọi giá trị khác không hợp lệ.
 * Tên đăng nhập `qua.nhanh` luôn nhận 429 "thao tác quá nhanh" để thử đếm ngược.
 */
import type { AuthApi } from '@/features/auth/api/authApi';
import type { AuthTarget, ChangePasswordRequest, ResetPasswordRequest } from '@/features/auth/types/auth';
import type { EndpointCode } from '@/lib/api/envelope';

import { recordAudit, recordPlatformAudit } from './audit';
import { getDb, saveDb, type MockAccountState } from './db';
import { delay, displayDate, enforceRateLimit, fail, requireClaims, today } from './mockServer';
import { issueMockToken } from './mockToken';
import { masterTenantOf, tenantDbOf, tenantDisplayName } from './tenantContext';

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60_000;
const RATE_LIMIT_PROBE = 'qua.nhanh';
const NOT_READY = ['PENDING', 'PROVISIONING', 'PROVISION_FAILED'];

/** Kiểm mật khẩu: sai 5 lần liên tiếp → khoá 15 phút; đang khoá thì đúng mật khẩu vẫn từ chối. */
function checkPassword(endpoint: EndpointCode, account: MockAccountState | undefined, password: string): void {
  if (account?.lockedUntil && account.lockedUntil > Date.now()) {
    fail(endpoint, 429, 'MSG-11', { params: { n: Math.ceil((account.lockedUntil - Date.now()) / 60_000) } });
  }
  // Sai tên đăng nhập và sai mật khẩu trả CÙNG một lỗi — không lộ tài khoản nào tồn tại
  if (!account) fail(endpoint, 401, 'MSG-10');
  if (account.password !== password) {
    account.failedAttempts += 1;
    if (account.failedAttempts >= MAX_FAILED) {
      account.lockedUntil = Date.now() + LOCK_MS;
      account.failedAttempts = 0;
      saveDb();
      fail(endpoint, 429, 'MSG-11', { params: { n: LOCK_MS / 60_000 } });
    }
    saveDb();
    fail(endpoint, 401, 'MSG-10');
  }
  account.failedAttempts = 0;
  account.lockedUntil = null;
}

function validateNewPassword(
  endpoint: EndpointCode,
  body: Pick<ChangePasswordRequest, 'newPassword' | 'confirmPassword'>,
  current?: string,
): void {
  const { newPassword, confirmPassword } = body;
  // Mật khẩu mới: 8–100 ký tự, có chữ cái và chữ số, khác mật khẩu hiện tại
  const weak =
    newPassword.length < 8 ||
    newPassword.length > 100 ||
    !/[A-Za-z]/.test(newPassword) ||
    !/\d/.test(newPassword) ||
    newPassword === current;
  if (weak) fail(endpoint, 400, 'MSG-25', { fields: [{ key: 'newPassword', message: '' }] });
  if (newPassword !== confirmPassword) {
    fail(endpoint, 400, 'MSG-26', { fields: [{ key: 'confirmPassword', message: '' }] });
  }
}

function checkResetToken(endpoint: EndpointCode, token: string): void {
  if (token === 'mock-expired-token') fail(endpoint, 400, 'MSG-22');
  if (token === 'mock-used-token') fail(endpoint, 400, 'MSG-23');
  if (token !== 'mock-valid-token') fail(endpoint, 400, 'MSG-21');
}

/** Mã ba điểm cuối quên / kiểm / đặt lại mật khẩu theo phạm vi — để lỗi ghi đúng mã điểm cuối. */
function endpointsOf(target: AuthTarget) {
  return target.scope === 'PLATFORM'
    ? { forgot: 'EP-04-03', verify: 'EP-04-04', reset: 'EP-04-05' }
    : { forgot: 'EP-04-11', verify: 'EP-04-12', reset: 'EP-04-13' };
}

/** Bộ điều hợp mock của cổng xác thực — đăng nhập hai khu, quên và đặt lại mật khẩu, đổi mật khẩu. */
export const authMockApi: AuthApi = {
  async loginPlatform(body) {
    await delay();
    const ep = 'EP-04-01';
    if (body.username === RATE_LIMIT_PROBE) fail(ep, 429, 'MSG-17', { retryAfterSec: 5, params: { n: 5 } });
    enforceRateLimit(ep, 'login');
    const admin = getDb().master.systemAdmins.find((a) => a.username === body.username.trim());
    checkPassword(ep, admin, body.password);
    if (admin!.status !== 'ACTIVE') fail(ep, 403, 'MSG-12');
    // Đăng nhập thành công: ghi mốc đăng nhập (trang Tài khoản quản trị) và một dòng LOGIN vào nhật ký nền tảng
    admin!.lastLoginAt = new Date().toISOString();
    const master = getDb().master;
    recordPlatformAudit(master, { actorAdminId: admin!.id, tenantId: null, action: 'LOGIN', targetType: 'SYSTEM_ADMIN', targetId: admin!.username });
    saveDb();
    const { token, expiresAt } = issueMockToken(admin!.id, null);
    return { token, expiresAt, user: { id: admin!.id, username: admin!.username, fullName: admin!.fullName, scope: 'PLATFORM' } };
  },

  async loginTenant(tenantCode, body) {
    await delay();
    const ep = 'EP-04-09';
    if (body.username === RATE_LIMIT_PROBE) fail(ep, 429, 'MSG-17', { retryAfterSec: 5, params: { n: 5 } });
    enforceRateLimit(ep, 'login');
    // 1. Tra doanh nghiệp ở Master. Chưa sẵn sàng được đối xử như không tồn tại
    const tenant = masterTenantOf(tenantCode);
    const db = tenantDbOf(tenantCode);
    if (!tenant || !db || NOT_READY.includes(tenant.status)) fail(ep, 404, 'MSG-32');
    // 2. Kết nối CSDL của doanh nghiệp — không lộ tên máy chủ hay tên CSDL
    if (tenant.unreachable) fail(ep, 503, 'MSG-51');
    // 3–4. Tra tài khoản TRONG vùng dữ liệu đó, khoá tạm, đối chiếu mật khẩu
    const user = db.users.find((u) => u.username === body.username.trim());
    checkPassword(ep, user, body.password);
    // 5. CHỈ KHI mật khẩu đúng mới nói trạng thái doanh nghiệp — người lạ không dò được doanh nghiệp đang bị khoá
    const name = tenantDisplayName(tenant);
    if (tenant.status === 'ACTIVE' && tenant.expireDate < today()) tenant.status = 'EXPIRED'; // quá hạn thì tự chuyển EXPIRED
    saveDb();
    if (tenant.status === 'SUSPENDED') fail(ep, 403, 'MSG-13', { params: { ten: name } });
    if (tenant.status === 'EXPIRED') fail(ep, 403, 'MSG-14', { params: { ten: name, ngay: displayDate(tenant.expireDate) } });
    if (tenant.status === 'TERMINATED') fail(ep, 403, 'MSG-15', { params: { ten: name } });
    if (tenant.effectiveDate > today()) fail(ep, 403, 'MSG-18', { params: { ten: name, ngay: displayDate(tenant.effectiveDate) } });
    // 6. Trạng thái tài khoản
    if (user!.status !== 'ACTIVE') fail(ep, 403, 'MSG-12');
    // 7. Ghi LOGIN vào nhật ký của chính doanh nghiệp và mốc đăng nhập gần nhất ở hồ sơ
    recordAudit(db, { actorUserId: user!.id, action: 'LOGIN' });
    user!.lastLoginAt = new Date().toISOString();
    saveDb();
    // 8. Mã đăng nhập { sub, tenant, iat, exp } — KHÔNG kèm tập quyền
    const { token, expiresAt } = issueMockToken(user!.id, tenant.code);
    return {
      token,
      expiresAt,
      mustChangePassword: user!.mustChangePassword,
      privacyNoticeRequired: user!.privacyAckAt === null,
      user: { id: user!.id, username: user!.username, fullName: user!.fullName, language: user!.language },
    };
  },

  async requestPasswordReset(target) {
    await delay();
    enforceRateLimit(endpointsOf(target).forgot as EndpointCode, 'forgot');
    // Luôn thành công, dù địa chỉ có tồn tại hay không — không lộ tài khoản
  },

  async verifyResetToken(target, body) {
    await delay();
    const ep = endpointsOf(target).verify as EndpointCode;
    enforceRateLimit(ep, 'login');
    checkResetToken(ep, body.token);
    return { valid: true, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() };
  },

  async resetPassword(target, body: ResetPasswordRequest) {
    await delay();
    const ep = endpointsOf(target).reset as EndpointCode;
    enforceRateLimit(ep, 'login');
    checkResetToken(ep, body.token);
    validateNewPassword(ep, body);
  },

  async changePassword(scope, body) {
    await delay();
    const ep: EndpointCode = scope === 'PLATFORM' ? 'EP-04-06' : 'EP-04-14';
    const claims = requireClaims(ep, scope);
    const account =
      scope === 'PLATFORM'
        ? getDb().master.systemAdmins.find((a) => String(a.id) === claims.sub)
        : tenantDbOf(claims.tenant ?? '')?.users.find((u) => String(u.id) === claims.sub);
    if (!account) fail(ep, 401, 'MSG-16');
    // Sai mật khẩu hiện tại → báo lỗi ở ô mật khẩu hiện tại
    if (account.password !== body.currentPassword) {
      fail(ep, 400, 'MSG-27', { fields: [{ key: 'currentPassword', message: '' }] });
    }
    validateNewPassword(ep, body, account.password);
    account.password = body.newPassword;
    account.mustChangePassword = false;
    saveDb();
  },
};
