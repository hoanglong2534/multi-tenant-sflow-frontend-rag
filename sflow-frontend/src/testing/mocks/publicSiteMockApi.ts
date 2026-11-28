/**
 * Máy chủ mock của trang giới thiệu công khai: bảng giá lấy từ các gói đang bán, nhận yêu cầu tư vấn của khách. Không cần
 * đăng nhập. Chống gửi tự động bằng ô bẫy (người thật không thấy) và giới hạn 3 lần gửi mỗi 10 phút.
 */
import type { PublicSiteApi } from '@/features/platform/api/publicSiteApi';
import type { ContactRequestInput, PublicPackage } from '@/features/platform/types/contactRequest';

import { getDb, saveDb } from './db';
import { delay, enforceRateLimit, fail } from './mockServer';
import type { MockPackage } from './model';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Số điện thoại: chữ số, dấu cách, `+`, `.`, `-`, ngoặc; đếm riêng chữ số. */
const PHONE_PATTERN = /^[0-9+().\-\s]+$/;
const PHONE_DIGITS_MIN = 9;
const PHONE_DIGITS_MAX = 15;
const COMPANY_MIN = 2;
const COMPANY_MAX = 255;
const NAME_MIN = 2;
const NAME_MAX = 100;
const EMAIL_MAX = 100;
const MESSAGE_MAX = 1000;
const EXPECTED_USERS_MAX = 100_000;

/** Gói đổi sang dạng hiện trên bảng giá — bỏ số liệu nội bộ. */
function toPublicPackage(item: MockPackage): PublicPackage {
  return {
    id: item.id,
    packageCode: item.packageCode,
    packageName: item.packageName,
    description: item.description,
    features: item.features,
    price: item.price,
    durationMonths: item.durationMonths,
    maxUsers: item.maxUsers,
    maxDepartments: item.maxDepartments,
    storageLimitGb: item.storageLimitGb,
    maxFormTemplates: item.maxFormTemplates,
    maxTicketsPerMonth: item.maxTicketsPerMonth,
    maxAiCallsPerMonth: item.maxAiCallsPerMonth,
    maxKnowledgeChunks: item.maxKnowledgeChunks,
  };
}

/** `true` khi độ dài chuỗi đã cắt khoảng trắng nằm trong khoảng cho phép. */
function lengthBetween(value: string, min: number, max: number): boolean {
  const length = value.trim().length;
  return length >= min && length <= max;
}

/** Tên các ô sai của yêu cầu tư vấn; rỗng = hợp lệ. */
function invalidFields(input: ContactRequestInput, activePackageIds: Set<number>): string[] {
  const bad: string[] = [];
  if (!lengthBetween(input.companyName, COMPANY_MIN, COMPANY_MAX)) bad.push('companyName');
  if (!lengthBetween(input.contactName, NAME_MIN, NAME_MAX)) bad.push('contactName');
  const email = input.email.trim();
  if (!EMAIL_PATTERN.test(email) || email.length > EMAIL_MAX) bad.push('email');
  const digitCount = input.phone.replace(/\D/g, '').length;
  if (!PHONE_PATTERN.test(input.phone) || digitCount < PHONE_DIGITS_MIN || digitCount > PHONE_DIGITS_MAX) bad.push('phone');
  if (input.packageId !== null && !activePackageIds.has(input.packageId)) bad.push('packageId');
  const users = input.expectedUsers;
  if (users !== null && (!Number.isInteger(users) || users < 1 || users > EXPECTED_USERS_MAX)) bad.push('expectedUsers');
  if (input.message !== null && input.message.length > MESSAGE_MAX) bad.push('message');
  return bad;
}

/** Bộ điều hợp mock của trang giới thiệu công khai. */
export const publicSiteMockApi: PublicSiteApi = {
  async listPublicPackages() {
    await delay();
    return getDb()
      .master.packages.filter((item) => item.isActive)
      .sort((a, b) => a.price - b.price)
      .map(toPublicPackage);
  },

  async submitContactRequest(input) {
    await delay();
    enforceRateLimit('EP-03-58', 'contact');
    // Máy gửi tự động điền cả ô bẫy: trả như thành công để nó không thử lại, nhưng không ghi gì
    if (input.website.trim() !== '') return;
    const master = getDb().master;
    const activePackageIds = new Set(master.packages.filter((item) => item.isActive).map((item) => item.id));
    const bad = invalidFields(input, activePackageIds);
    if (bad.length > 0) {
      fail('EP-03-58', 400, 'MSG-58', { params: { n: bad.length }, fields: bad.map((key) => ({ key, message: '' })) });
    }
    master.seq.contactRequest += 1;
    const now = new Date().toISOString();
    master.contactRequests.push({
      id: master.seq.contactRequest,
      companyName: input.companyName.trim(),
      contactName: input.contactName.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim(),
      packageId: input.packageId,
      expectedUsers: input.expectedUsers,
      message: input.message?.trim() || null,
      status: 'NEW',
      note: null,
      tenantId: null,
      createdAt: now,
      updatedAt: now,
    });
    saveDb();
  },
};
