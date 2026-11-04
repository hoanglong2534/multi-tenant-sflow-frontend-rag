/**
 * Máy chủ mock của màn Yêu cầu tư vấn (khu quản trị nền tảng): danh sách khách để lại thông tin trên trang giới thiệu, đổi
 * trạng thái, ghi chú, gắn doanh nghiệp đã tạo. Chỉ quản trị viên nền tảng gọi được.
 */
import type { ContactRequestApi } from '@/features/platform/api/contactRequestApi';
import type { ContactRequestRow, ContactRequestUpdate } from '@/features/platform/types/contactRequest';
import type { EndpointCode } from '@/lib/api/envelope';

import { getDb, saveDb } from './db';
import { delay, fail } from './mockServer';
import type { MasterDb, MockContactRequest } from './model';
import { requireSystemAdmin } from './platformContext';
import { matchesQuery, paginate } from './query';

const NOTE_MAX = 1000;
const STATUSES: readonly MockContactRequest['status'][] = ['NEW', 'CONTACTED', 'CONVERTED', 'REJECTED'];

/** Yêu cầu đổi sang dòng phản hồi — kèm tên gói và doanh nghiệp đã tạo. */
function toRow(master: MasterDb, request: MockContactRequest): ContactRequestRow {
  const pkg = master.packages.find((item) => item.id === request.packageId);
  const tenant = master.tenants.find((item) => item.id === request.tenantId);
  return {
    id: request.id,
    companyName: request.companyName,
    contactName: request.contactName,
    email: request.email,
    phone: request.phone,
    package: pkg ? { id: pkg.id, name: pkg.packageName } : null,
    expectedUsers: request.expectedUsers,
    message: request.message,
    status: request.status,
    note: request.note,
    tenant: tenant ? { id: tenant.id, code: tenant.code, name: tenant.name } : null,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

/** Tìm yêu cầu theo khoá; không có → 404. */
function requestById(endpoint: EndpointCode, master: MasterDb, id: number): MockContactRequest {
  const found = master.contactRequests.find((request) => request.id === id);
  if (!found) fail(endpoint, 404, 'MSG-32');
  return found;
}

/** Kiểm thân yêu cầu đổi; sai ô nào → 400 kèm tên ô. Có gửi khoá doanh nghiệp thì doanh nghiệp phải có thật. */
function validateUpdate(master: MasterDb, input: ContactRequestUpdate): void {
  const bad: string[] = [];
  if (!STATUSES.includes(input.status)) bad.push('status');
  if (input.note !== null && input.note.length > NOTE_MAX) bad.push('note');
  const tenantExists = master.tenants.some((tenant) => tenant.id === input.tenantId);
  if (input.tenantId !== undefined && !tenantExists) bad.push('tenantId');
  if (bad.length > 0) {
    fail('EP-03-61', 400, 'MSG-58', { params: { n: bad.length }, fields: bad.map((key) => ({ key, message: '' })) });
  }
}

/** Bộ điều hợp mock của cổng yêu cầu tư vấn. */
export const contactRequestMockApi: ContactRequestApi = {
  async listContactRequests({ page, size, q, status }) {
    await delay();
    requireSystemAdmin('EP-03-59');
    const master = getDb().master;
    const rows = master.contactRequests
      .filter((request) => !status || request.status === status)
      .filter((request) => matchesQuery(q, request.companyName, request.contactName, request.email, request.phone))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((request) => toRow(master, request));
    return paginate('EP-03-59', rows, { page, size }, {}, null);
  },

  async getContactRequest(id) {
    await delay();
    requireSystemAdmin('EP-03-60');
    const master = getDb().master;
    return toRow(master, requestById('EP-03-60', master, id));
  },

  async updateContactRequest(id, input) {
    await delay();
    requireSystemAdmin('EP-03-61');
    const master = getDb().master;
    const request = requestById('EP-03-61', master, id);
    validateUpdate(master, input);
    request.status = input.status;
    request.note = input.note?.trim() || null;
    // Gắn doanh nghiệp khi vừa tạo từ yêu cầu; đổi sang trạng thái khác "đã tạo doanh nghiệp" thì bỏ liên kết cũ
    if (input.tenantId !== undefined) request.tenantId = input.tenantId;
    if (input.status !== 'CONVERTED') request.tenantId = null;
    request.updatedAt = new Date().toISOString();
    saveDb();
    return toRow(master, request);
  },
};
