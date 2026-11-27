/**
 * Bộ điều hợp MOCK của hồ sơ cá nhân — cùng hành vi máy chủ thật: chỉ sửa được điện thoại, giới tính, ngày sinh, ngôn ngữ;
 * họ tên, thư, đơn vị, chức danh gửi lên bị bỏ qua · ảnh đại diện chỉ nhận jpg, jpeg, png, tối đa 2 MB, cạnh ngắn từ 100
 * điểm ảnh. Ảnh lưu ở kho ảnh riêng của mock (imageStore.ts).
 */
import type { ProfileApi } from '@/features/auth/api/profileApi';
import { AVATAR_EXTENSIONS, AVATAR_MAX_MB, AVATAR_MIN_EDGE_PX, type MyProfile } from '@/features/auth/types/profile';
import type { EndpointCode } from '@/lib/api/envelope';
import { isLanguage } from '@/types/enums';
import { BYTES_PER_MB } from '@/utils/file/fileSize';
import { fileExtension, readFileAsDataUrl, readImageSize } from '@/utils/file/imageFile';

import { saveDb } from './db';
import { removeAvatar, resolveAvatarUrl, storeAvatar } from './imageStore';
import type { MockUser, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { rolesOf } from './rbac';
import { tenantSession } from './tenantContext';
import { failFields, invalidPersonalFields } from './userRules';

/** Đổi người dùng thành hồ sơ cá nhân trả cho giao diện. */
function toMyProfile(tenantCode: string, db: TenantDb, user: MockUser): MyProfile {
  const department = db.departments.find((candidate) => candidate.id === user.departmentId);
  const position = db.positions.find((candidate) => candidate.id === user.positionId);
  return {
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    gender: user.gender,
    dob: user.dob,
    avatarUrl: resolveAvatarUrl(tenantCode, user.id, user.avatarUrl),
    departmentName: department?.name ?? null,
    positionName: position?.name ?? null,
    roleNames: rolesOf(db, user).map((role) => role.name),
    language: user.language,
  };
}

/** Báo tệp ảnh không hợp lệ → 400, kèm đuôi và dung lượng thật của tệp. */
function failAvatar(endpoint: EndpointCode, file: File): never {
  const sizeMb = Math.round((file.size / BYTES_PER_MB) * 100) / 100;
  fail(endpoint, 400, 'MSG-84', {
    params: { danhSachDuoi: AVATAR_EXTENSIONS.join(', '), n: AVATAR_MAX_MB, duoiThat: fileExtension(file.name) || '—', kichThuocThat: sizeMb },
    fields: [{ key: 'file', message: '' }],
  });
}

/** Kiểm tệp ảnh đại diện rồi đọc thành data URL; sai → 400. */
async function readValidAvatar(endpoint: EndpointCode, file: File): Promise<string> {
  const extension = fileExtension(file.name);
  const isAllowedType = (AVATAR_EXTENSIONS as readonly string[]).includes(extension);
  if (!isAllowedType || file.size > AVATAR_MAX_MB * BYTES_PER_MB) failAvatar(endpoint, file);
  const size = await readImageSize(file);
  if (!size || Math.min(size.width, size.height) < AVATAR_MIN_EDGE_PX) failAvatar(endpoint, file);
  return readFileAsDataUrl(file);
}

/** Bộ điều hợp mock của cổng hồ sơ cá nhân. */
export const profileMockApi: ProfileApi = {
  async getProfile() {
    await delay();
    const { tenant, db, user } = tenantSession('EP-04-16');
    return toMyProfile(tenant.code, db, user);
  },

  async updateProfile(input) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-04-17');
    const bad: string[] = invalidPersonalFields(input);
    if (!isLanguage(input.language)) bad.push('language');
    if (bad.length > 0) failFields('EP-04-17', bad);
    user.phone = input.phone?.trim() || null;
    user.gender = input.gender;
    user.dob = input.dob;
    user.language = input.language;
    saveDb();
    return toMyProfile(tenant.code, db, user);
  },

  async uploadAvatar(file) {
    await delay();
    const { tenant, user } = tenantSession('EP-04-18');
    const dataUrl = await readValidAvatar('EP-04-18', file);
    try {
      user.avatarUrl = storeAvatar(tenant.code, user.id, dataUrl);
    } catch {
      // Trình duyệt hết chỗ lưu — như máy chủ ghi tệp lỗi
      fail('EP-04-18', 500, 'MSG-59', { reference: 'MOCK-AVATAR-STORAGE' });
    }
    saveDb();
    return { avatarUrl: resolveAvatarUrl(tenant.code, user.id, user.avatarUrl) ?? '' };
  },

  async deleteAvatar() {
    await delay();
    const { tenant, user } = tenantSession('EP-04-19');
    removeAvatar(tenant.code, user.id);
    user.avatarUrl = null;
    saveDb();
  },
};
