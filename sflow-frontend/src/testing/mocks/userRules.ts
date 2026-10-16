/**
 * Quy tắc dùng chung khi tạo tài khoản nhân viên ở mock — trang hồ sơ nhân viên và nhập hàng loạt cùng dùng: kiểm từng ô,
 * kiểm trùng tên đăng nhập và thư trong doanh nghiệp, hạn mức số người dùng của gói, và dựng bản ghi người dùng mới kèm vai
 * trò mặc định theo chức danh, thông báo chào mừng, thư thông tin tài khoản.
 */
import type { UserInput } from '@/features/organization/types/user';
import type { EndpointCode } from '@/lib/api/envelope';
import { GENDERS, isLanguage } from '@/types/enums';

import { getDb } from './db';
import { generatePassword, sendMail } from './mail';
import type { MockTenant, MockUser, TenantDb } from './model';
import { fail, today } from './mockServer';
import { pushNotification } from './notify';
import { isListed } from './rbac';
import { account } from './seed/master';
import { packageOf, tenantDisplayName } from './tenantContext';

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,50}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MIN = 6;
const EMAIL_MAX = 100;
const NAME_MIN = 3;
const NAME_MAX = 100;
const PHONE_PATTERN = /^[0-9+().\s-]{9,20}$/;
/** Tuổi nhỏ nhất và lớn nhất của ngày sinh hợp lệ, tính tới hôm nay. */
const AGE_MIN = 16;
const AGE_MAX = 100;

/** Tên ô bị lỗi trong một lần kiểm — khớp tên trường của biểu mẫu. */
export type UserField = keyof UserInput;

/** Số tuổi tròn tính tới hôm nay của một ngày sinh `yyyy-MM-dd`; `null` khi ngày không đọc được. */
function ageOf(dob: string): number | null {
  const [year, month, day] = dob.split('-').map(Number);
  if (!year || !month || !day) return null;
  const [nowYear = 0, nowMonth = 0, nowDay = 0] = today().split('-').map(Number);
  const hadBirthday = nowMonth > month || (nowMonth === month && nowDay >= day);
  return nowYear - year - (hadBirthday ? 0 : 1);
}

/** Thư điện tử đã cắt khoảng trắng và chuyển chữ thường — máy chủ lưu dạng này. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Các ô thông tin cá nhân người dùng tự sửa được trên hồ sơ của mình. */
export type PersonalFields = Pick<UserInput, 'phone' | 'gender' | 'dob'>;

/** Kiểm điện thoại, giới tính, ngày sinh (16–100 tuổi); trả tên các ô sai. */
export function invalidPersonalFields(input: PersonalFields): (keyof PersonalFields)[] {
  const bad: (keyof PersonalFields)[] = [];
  if (input.phone && !PHONE_PATTERN.test(input.phone.trim())) bad.push('phone');
  if (input.gender && !GENDERS.includes(input.gender)) bad.push('gender');
  if (input.dob) {
    const age = ageOf(input.dob);
    if (age === null || age < AGE_MIN || age > AGE_MAX) bad.push('dob');
  }
  return bad;
}

/**
 * Kiểm các ô của hồ sơ nhân viên, không kiểm trùng.
 * @param checkUsername `false` khi sửa — tên đăng nhập không sửa được nên bỏ qua.
 * @returns tên các ô sai; rỗng khi hợp lệ.
 */
export function invalidUserFields(db: TenantDb, input: UserInput, checkUsername: boolean): UserField[] {
  const bad: UserField[] = [];
  if (checkUsername && !USERNAME_PATTERN.test(input.username?.trim() ?? '')) bad.push('username');
  const email = normalizeEmail(input.email ?? '');
  if (!EMAIL_PATTERN.test(email) || email.length < EMAIL_MIN || email.length > EMAIL_MAX) bad.push('email');
  const nameLength = input.fullName?.trim().length ?? 0;
  if (nameLength < NAME_MIN || nameLength > NAME_MAX) bad.push('fullName');
  bad.push(...invalidPersonalFields(input));
  if (!db.departments.some((department) => department.id === input.departmentId)) bad.push('departmentId');
  const position = db.positions.find((candidate) => candidate.id === input.positionId);
  // Chức danh gắn với một đơn vị chỉ chọn được cho người thuộc đúng đơn vị đó
  const positionFits = position && (position.departmentId === null || position.departmentId === input.departmentId);
  if (!positionFits) bad.push('positionId');
  if (!isLanguage(input.language)) bad.push('language');
  return bad;
}

/** Báo lỗi các ô sai → 400. */
export function failFields(endpoint: EndpointCode, fields: string[]): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: fields.length }, fields: fields.map((key) => ({ key, message: '' })) });
}

/** `true` khi tên đăng nhập đã có người dùng trong doanh nghiệp — kể cả người đã xoá mềm, vì cột vẫn duy nhất. */
export function usernameTaken(db: TenantDb, username: string, exceptUserId: number | null = null): boolean {
  const wanted = username.trim().toLowerCase();
  return db.users.some((user) => user.id !== exceptUserId && user.username.toLowerCase() === wanted);
}

/** `true` khi thư điện tử đã có người dùng trong doanh nghiệp. */
export function emailTaken(db: TenantDb, email: string, exceptUserId: number | null = null): boolean {
  const wanted = normalizeEmail(email);
  return db.users.some((user) => user.id !== exceptUserId && user.email.toLowerCase() === wanted);
}

/** Hạn mức số người dùng của doanh nghiệp: tên gói, tối đa (`null` = không giới hạn), số người hiện có. */
export function userQuotaOf(tenant: MockTenant, db: TenantDb): { packageName: string; limit: number | null; current: number } {
  const pkg = packageOf(tenant);
  const current = db.users.filter(isListed).length;
  return { packageName: pkg.packageName, limit: pkg.maxUsers, current };
}

/** Số suất người dùng còn lại; `null` khi gói không giới hạn. */
export function remainingSeats(tenant: MockTenant, db: TenantDb): number | null {
  const quota = userQuotaOf(tenant, db);
  return quota.limit === null ? null : Math.max(0, quota.limit - quota.current);
}

/** Chặn tạo thêm `count` người khi vượt hạn mức → 429 nêu tên gói, hạn mức, số hiện có. */
export function assertSeatsAvailable(endpoint: EndpointCode, tenant: MockTenant, db: TenantDb, count: number): void {
  const quota = userQuotaOf(tenant, db);
  if (quota.limit === null || quota.current + count <= quota.limit) return;
  fail(endpoint, 429, 'MSG-40', { params: { tenGoi: quota.packageName, hanMuc: quota.limit, hienTai: quota.current } });
}

/** Kết quả tạo một tài khoản ở mock. */
export interface CreatedAccount {
  /** Người dùng vừa tạo. */
  user: MockUser;
  /** `false` khi dịch vụ thư lỗi — tài khoản vẫn được tạo. */
  mailSent: boolean;
}

/**
 * Tạo một tài khoản đã qua kiểm: mật khẩu tạm ngẫu nhiên, vai trò mặc định theo chức danh (khi không truyền vai trò),
 * thông báo chào mừng trong ứng dụng, thư thông tin tài khoản nếu được bật. Không kiểm hạn mức — người gọi kiểm trước.
 */
export function createAccount(
  tenant: MockTenant,
  db: TenantDb,
  input: UserInput,
  options: { roleIds?: number[]; sendAccountMail: boolean },
): CreatedAccount {
  const position = db.positions.find((candidate) => candidate.id === input.positionId);
  const roleIds = options.roleIds ?? [...(position?.defaultRoleIds ?? [])];
  db.seq.user += 1;
  const user: MockUser = {
    ...account({ password: generatePassword(), mustChangePassword: input.mustChangePassword }),
    id: db.seq.user,
    username: input.username.trim(),
    fullName: input.fullName.trim(),
    email: normalizeEmail(input.email),
    status: 'ACTIVE',
    roleIds,
    departmentId: input.departmentId,
    positionId: input.positionId,
    language: input.language,
    privacyAckAt: null,
    phone: input.phone?.trim() || null,
    gender: input.gender,
    dob: input.dob,
    avatarUrl: null,
    lastLoginAt: null,
    deletedAt: null,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  pushNotification(db, {
    userId: user.id,
    type: 'ACCOUNT_CREATED',
    params: { tenDoanhNghiep: tenantDisplayName(tenant) },
    link: '/profile',
  });
  const mailSent = options.sendAccountMail
    ? sendMail(getDb().master, { template: 'MAIL-07', to: user.email, subject: 'Thông tin tài khoản của bạn' })
    : true;
  return { user, mailSent };
}
