/**
 * Bộ điều hợp MOCK của tài khoản quản trị nền tảng — cùng giao diện SystemAdminApi, cùng hành vi 07 §7.6 EP-03-44 → 48:
 * tên đăng nhập, thư duy nhất (MSG-61) · luôn còn ít nhất một tài khoản hoạt động (BR-12, MSG-71) · khoá có hiệu lực ở
 * yêu cầu kế tiếp (`requireSystemAdmin` kiểm trạng thái mỗi yêu cầu) · thư lỗi thì thao tác vẫn có hiệu lực (MSG-52).
 * Địa chỉ thư có chữ `loimail` giả lập dịch vụ thư lỗi.
 */
import type { SystemAdminApi } from '@/features/platform/api/systemAdminApi';
import type { SystemAdminCreateInput, SystemAdminRow } from '@/features/platform/types/operations';
import type { EndpointCode } from '@/lib/api/envelope';

import { recordPlatformAudit } from './audit';
import { getDb, saveDb } from './db';
import { delay, fail } from './mockServer';
import type { MasterDb, MockSystemAdmin } from './model';
import { requireSystemAdmin } from './platformContext';
import { matchesQuery, paginate } from './query';
import { account } from './seed/master';

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,50}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MIN = 6;
const EMAIL_MAX = 100;
const NAME_MIN = 3;
const NAME_MAX = 100;
/** Độ dài mật khẩu sinh ngẫu nhiên (02 SCR-25). */
const GENERATED_PASSWORD_LENGTH = 12;
const PASSWORD_LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const PASSWORD_DIGITS = '23456789';
/** Chữ trong địa chỉ thư giả lập dịch vụ thư lỗi (BR-70). */
const MAIL_FAILURE_MARK = 'loimail';

/** Tài khoản đổi sang dòng phản hồi — bỏ mật khẩu, đổi mốc khoá tạm sang ISO khi còn hiệu lực. */
function toRow(admin: MockSystemAdmin): SystemAdminRow {
  const isTempLocked = admin.lockedUntil !== null && admin.lockedUntil > Date.now();
  return {
    id: admin.id,
    username: admin.username,
    fullName: admin.fullName,
    email: admin.email,
    status: admin.status,
    lastLoginAt: admin.lastLoginAt,
    lockedUntil: isTempLocked && admin.lockedUntil !== null ? new Date(admin.lockedUntil).toISOString() : null,
    createdAt: admin.createdAt,
  };
}

/** Mật khẩu ngẫu nhiên 12 ký tự có cả chữ và số (BR-15) — bỏ các ký tự dễ nhầm như `l`, `1`, `O`, `0`. */
function generatePassword(): string {
  const all = PASSWORD_LETTERS + PASSWORD_DIGITS;
  const random = new Uint32Array(GENERATED_PASSWORD_LENGTH);
  crypto.getRandomValues(random);
  const chars = [...random].map((value) => all[value % all.length] ?? 'a');
  // Bảo đảm có ít nhất một chữ và một số ở hai vị trí đầu
  chars[0] = PASSWORD_LETTERS[(random[0] ?? 0) % PASSWORD_LETTERS.length] ?? 'a';
  chars[1] = PASSWORD_DIGITS[(random[1] ?? 0) % PASSWORD_DIGITS.length] ?? '2';
  return chars.join('');
}

/** `true` khi mật khẩu đạt BR-15: từ 8 ký tự, có ít nhất một chữ cái và một chữ số. */
function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

/** Kiểm dữ liệu biểu mẫu tạo tài khoản; sai ô nào → 400 MSG-58 kèm tên ô. */
function validateInput(endpoint: EndpointCode, input: SystemAdminCreateInput): void {
  const badFields: string[] = [];
  if (!USERNAME_PATTERN.test(input.username)) badFields.push('username');
  const nameLength = input.fullName.trim().length;
  if (nameLength < NAME_MIN || nameLength > NAME_MAX) badFields.push('fullName');
  const email = input.email.trim();
  if (!EMAIL_PATTERN.test(email) || email.length < EMAIL_MIN || email.length > EMAIL_MAX) badFields.push('email');
  if (input.initialPassword && !isStrongPassword(input.initialPassword)) badFields.push('initialPassword');
  if (badFields.length > 0) {
    fail(endpoint, 400, 'MSG-58', { params: { n: badFields.length }, fields: badFields.map((key) => ({ key, message: '' })) });
  }
}

/** Gửi MAIL-07 kèm mật khẩu; `false` khi dịch vụ thư lỗi — mật khẩu vẫn có hiệu lực. */
function sendAccountMail(master: MasterDb, admin: MockSystemAdmin): boolean {
  if (admin.email.includes(MAIL_FAILURE_MARK)) return false;
  master.mailOutbox.push({
    template: 'MAIL-07',
    to: admin.email,
    subject: 'Thông tin tài khoản quản trị nền tảng',
    sentAt: new Date().toISOString(),
  });
  return true;
}

/** Tìm tài khoản theo khoá; không có → 404 MSG-32. */
function adminById(endpoint: EndpointCode, master: MasterDb, id: number): MockSystemAdmin {
  const found = master.systemAdmins.find((admin) => admin.id === id);
  if (!found) fail(endpoint, 404, 'MSG-32');
  return found;
}

/** Bộ điều hợp mock của cổng tài khoản quản trị nền tảng. */
export const systemAdminMockApi: SystemAdminApi = {
  async listSystemAdmins({ page, size, q, status }) {
    await delay();
    requireSystemAdmin('EP-03-44');
    const rows = getDb()
      .master.systemAdmins.filter((admin) => !status || admin.status === status)
      .filter((admin) => matchesQuery(q, admin.username, admin.fullName, admin.email))
      .sort((a, b) => a.id - b.id)
      .map(toRow);
    return paginate('EP-03-44', rows, { page, size }, {}, null);
  },

  async createSystemAdmin(input) {
    await delay();
    const actor = requireSystemAdmin('EP-03-45');
    validateInput('EP-03-45', input);
    const master = getDb().master;
    const username = input.username.trim();
    const email = input.email.trim();
    const usernameTaken = master.systemAdmins.some((admin) => admin.username.toLowerCase() === username.toLowerCase());
    if (usernameTaken) fail('EP-03-45', 400, 'MSG-61', { params: { giaTri: username }, fields: [{ key: 'username', message: '' }] });
    const emailTaken = master.systemAdmins.some((admin) => admin.email.toLowerCase() === email.toLowerCase());
    if (emailTaken) fail('EP-03-45', 400, 'MSG-61', { params: { giaTri: email }, fields: [{ key: 'email', message: '' }] });

    master.seq.systemAdmin += 1;
    const admin: MockSystemAdmin = {
      ...account({ password: input.initialPassword || generatePassword() }),
      id: master.seq.systemAdmin,
      username,
      fullName: input.fullName.trim(),
      email,
      status: 'ACTIVE',
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    master.systemAdmins.push(admin);
    const mailSent = sendAccountMail(master, admin);
    recordPlatformAudit(master, {
      actorAdminId: actor.id,
      tenantId: null,
      action: 'ADMIN_CREATE',
      targetType: 'SYSTEM_ADMIN',
      targetId: username,
      detail: mailSent ? 'Đã gửi MAIL-07' : 'Gửi MAIL-07 lỗi — mật khẩu vẫn có hiệu lực',
    });
    saveDb();
    return { admin: toRow(admin), mailSent };
  },

  async setSystemAdminStatus(id, targetStatus) {
    await delay();
    const actor = requireSystemAdmin('EP-03-46');
    const master = getDb().master;
    const admin = adminById('EP-03-46', master, id);
    if (admin.status === targetStatus) fail('EP-03-46', 409, 'MSG-34');
    if (targetStatus === 'INACTIVE') {
      const activeCount = master.systemAdmins.filter((candidate) => candidate.status === 'ACTIVE').length;
      if (activeCount <= 1) fail('EP-03-46', 422, 'MSG-71');
      // Giao diện vô hiệu nút Khoá trên dòng của chính mình; máy chủ vẫn chặn phòng gọi thẳng
      if (admin.id === actor.id) fail('EP-03-46', 403, 'MSG-30');
    }
    const before = admin.status;
    admin.status = targetStatus;
    recordPlatformAudit(master, {
      actorAdminId: actor.id,
      tenantId: null,
      action: 'ADMIN_LOCK',
      targetType: 'SYSTEM_ADMIN',
      targetId: admin.username,
      detail: `${before} → ${targetStatus}`,
    });
    saveDb();
    return toRow(admin);
  },

  async unlockSystemAdminLogin(id) {
    await delay();
    requireSystemAdmin('EP-03-47');
    const master = getDb().master;
    const admin = adminById('EP-03-47', master, id);
    admin.lockedUntil = null;
    admin.failedAttempts = 0;
    saveDb();
    return toRow(admin);
  },

  async resetSystemAdminPassword(id) {
    await delay();
    requireSystemAdmin('EP-03-48');
    const master = getDb().master;
    const admin = adminById('EP-03-48', master, id);
    admin.password = generatePassword();
    admin.mustChangePassword = true;
    const mailSent = sendAccountMail(master, admin);
    saveDb();
    return { mailSent };
  },
};
