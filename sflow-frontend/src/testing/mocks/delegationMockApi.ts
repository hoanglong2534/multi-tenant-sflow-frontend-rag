/**
 * Bộ điều hợp MOCK của uỷ quyền phê duyệt — cùng hành vi máy chủ thật: người uỷ quyền luôn là người đang đăng nhập; khai
 * mới chặn tự uỷ quyền, ngày kết thúc trước ngày bắt đầu, ngày bắt đầu trước hôm nay, khoảng quá 365 ngày, chồng lấn uỷ
 * quyền khác của mình, vòng uỷ quyền; sửa chỉ uỷ quyền sắp tới hoặc đang hiệu lực (bước đã giao không bị đảo ngược); huỷ
 * sớm; xoá chỉ uỷ quyền sắp tới chưa phát sinh bước. Người được uỷ quyền nhận thông báo.
 */
import type { DelegationApi } from '@/features/ticket/api/delegationApi';
import type { DelegationInput, DelegationRow } from '@/features/ticket/types/request';
import type { EndpointCode } from '@/lib/api/envelope';

import { saveDb } from './db';
import { isWorking } from './engine/candidateResolver';
import { delegatedStepCount, delegationStateOf, overlappingDelegation, reverseDelegation } from './engine/delegations';
import type { MockDelegation, MockUser, TenantDb } from './model';
import { delay, displayDate, fail, today, vietnamDateOf } from './mockServer';
import { pushNotification } from './notify';
import { matchesQuery } from './query';
import { cleanText, requiredPerson, session, userById } from './ticketView';

/** Khoảng uỷ quyền dài nhất, ngày. */
const MAX_RANGE_DAYS = 365;
const DAY_MS = 86_400_000;
/** Độ dài tối đa lý do vắng mặt, ký tự. */
const REASON_MAX = 500;
/** Thứ tự nhóm khi sắp danh sách: đang hiệu lực, sắp tới, rồi đã kết thúc và đã huỷ. */
const STATE_ORDER = { ACTIVE: 0, UPCOMING: 1, ENDED: 2, CANCELLED: 2 } as const;

/** Ngày theo giờ Việt Nam của một mốc ISO. */
function dayOf(iso: string): string {
  return vietnamDateOf(Date.parse(iso));
}

/** Một dòng uỷ quyền. */
function toRow(db: TenantDb, tenantCode: string, delegation: MockDelegation): DelegationRow {
  const toUser = userById(db, delegation.toUserId);
  return {
    id: delegation.id,
    fromUser: requiredPerson(db, tenantCode, delegation.fromUserId),
    toUser: requiredPerson(db, tenantCode, delegation.toUserId),
    toUserLocked: toUser?.status === 'LOCKED',
    fromDate: delegation.fromDate,
    toDate: delegation.toDate,
    reason: delegation.reason,
    state: delegationStateOf(delegation, today()),
    delegatedStepCount: delegatedStepCount(db, delegation, dayOf),
    createdAt: delegation.createdAt,
  };
}

/** Sắp: đang hiệu lực lên đầu, rồi sắp tới theo ngày bắt đầu tăng dần, cuối cùng đã kết thúc theo ngày kết thúc giảm dần. */
function compareRows(a: DelegationRow, b: DelegationRow): number {
  if (STATE_ORDER[a.state] !== STATE_ORDER[b.state]) return STATE_ORDER[a.state] - STATE_ORDER[b.state];
  if (a.state === 'UPCOMING') return a.fromDate.localeCompare(b.fromDate);
  if (a.state === 'ACTIVE') return a.toDate.localeCompare(b.toDate);
  return b.toDate.localeCompare(a.toDate);
}

/** Số ngày của khoảng (tính cả hai đầu). */
function rangeDays(fromDate: string, toDate: string): number {
  return Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / DAY_MS) + 1;
}

/**
 * Kiểm dữ liệu khai / sửa uỷ quyền theo bốn ràng buộc cùng các giới hạn ngày.
 * @param editing uỷ quyền đang sửa; `null` khi khai mới (khai mới mới chặn ngày bắt đầu trước hôm nay).
 * @returns người được uỷ quyền và lý do đã làm sạch.
 */
function validate(endpoint: EndpointCode, db: TenantDb, user: MockUser, input: DelegationInput, editing: MockDelegation | null) {
  const target = userById(db, input.toUserId);
  if (!target || !isWorking(target)) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'toUserId', message: '' }] });
  if (target.id === user.id) fail(endpoint, 400, 'MSG-106');
  const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!isDate(input.fromDate) || !isDate(input.toDate)) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'fromDate', message: '' }] });
  if (input.toDate < input.fromDate) fail(endpoint, 400, 'MSG-107');
  if (editing === null && input.fromDate < today()) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'fromDate', message: '' }] });
  if (rangeDays(input.fromDate, input.toDate) > MAX_RANGE_DAYS) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'toDate', message: '' }] });
  const reason = cleanText(endpoint, input.reason, 0, REASON_MAX);

  const overlap = overlappingDelegation(db, user.id, input.fromDate, input.toDate, today(), editing?.id ?? null);
  if (overlap) {
    const other = userById(db, overlap.toUserId);
    fail(endpoint, 422, 'MSG-108', { params: { tuNgay: displayDate(overlap.fromDate), denNgay: displayDate(overlap.toDate), hoTen: other?.fullName ?? '' } });
  }
  if (reverseDelegation(db, user.id, target.id, input.fromDate, input.toDate, today())) fail(endpoint, 422, 'MSG-109', { params: { hoTen: target.fullName } });
  return { target, reason };
}

/** Uỷ quyền do chính người gọi khai; không có → "không tìm thấy". */
function findOwn(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): MockDelegation {
  const delegation = db.approvalDelegations.find((candidate) => candidate.id === id && candidate.fromUserId === user.id);
  if (!delegation) fail(endpoint, 404, 'MSG-32');
  return delegation;
}

/** Báo người được uỷ quyền. */
function notifyReceiver(db: TenantDb, user: MockUser, target: MockUser, delegation: MockDelegation): void {
  pushNotification(db, {
    userId: target.id,
    type: 'DELEGATION_RECEIVED',
    params: { hoTen: user.fullName, tuNgay: displayDate(delegation.fromDate), denNgay: displayDate(delegation.toDate) },
    link: '/delegations',
  });
}

/** Bộ điều hợp mock của cổng uỷ quyền. */
export const delegationMockApi: DelegationApi = {
  async listDelegations() {
    await delay();
    const { db, user, tenant } = session('EP-08-37', 'DELEGATION_MANAGE');
    const given = db.approvalDelegations.filter((delegation) => delegation.fromUserId === user.id).map((delegation) => toRow(db, tenant.code, delegation));
    const received = db.approvalDelegations
      .filter((delegation) => delegation.toUserId === user.id)
      .map((delegation) => toRow(db, tenant.code, delegation))
      .filter((row) => row.state === 'ACTIVE' || row.state === 'UPCOMING');
    return { given: given.sort(compareRows), received: received.sort(compareRows) };
  },

  async getCandidates(q) {
    await delay();
    const { db, user, tenant } = session('EP-08-38', 'DELEGATION_MANAGE');
    return db.users
      .filter((candidate) => isWorking(candidate) && candidate.id !== user.id && (!q || matchesQuery(q, `${candidate.fullName} ${candidate.username}`)))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'))
      .map((candidate) => ({
        ...requiredPerson(db, tenant.code, candidate.id),
        departmentName: db.departments.find((department) => department.id === candidate.departmentId)?.name ?? null,
        positionName: db.positions.find((position) => position.id === candidate.positionId)?.name ?? null,
        openStepCount: 0,
      }));
  },

  async createDelegation(input) {
    await delay();
    const { db, user } = session('EP-08-39', 'DELEGATION_MANAGE');
    const { target, reason } = validate('EP-08-39', db, user, input, null);
    db.seq.delegation += 1;
    const delegation: MockDelegation = {
      id: db.seq.delegation,
      fromUserId: user.id,
      toUserId: target.id,
      fromDate: input.fromDate,
      toDate: input.toDate,
      reason,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.approvalDelegations.push(delegation);
    notifyReceiver(db, user, target, delegation);
    saveDb();
  },

  async updateDelegation(id, input) {
    await delay();
    const { db, user } = session('EP-08-40', 'DELEGATION_MANAGE');
    const delegation = findOwn('EP-08-40', db, user, id);
    const state = delegationStateOf(delegation, today());
    if (state !== 'ACTIVE' && state !== 'UPCOMING') fail('EP-08-40', 409, 'MSG-34', { params: { doiTuong: 'Uỷ quyền', ten: '', trangThai: 'Đã kết thúc' } });
    const { target, reason } = validate('EP-08-40', db, user, input, delegation);
    const receiverChanged = target.id !== delegation.toUserId;
    // Chỉ đổi khai báo — bước đã giao theo uỷ quyền trước đó giữ nguyên người nhận
    delegation.toUserId = target.id;
    delegation.fromDate = input.fromDate;
    delegation.toDate = input.toDate;
    delegation.reason = reason;
    if (receiverChanged) notifyReceiver(db, user, target, delegation);
    saveDb();
  },

  async cancelDelegation(id) {
    await delay();
    const { db, user } = session('EP-08-41', 'DELEGATION_MANAGE');
    const delegation = findOwn('EP-08-41', db, user, id);
    delegation.isActive = false;
    saveDb();
  },

  async deleteDelegation(id) {
    await delay();
    const { db, user } = session('EP-08-42', 'DELEGATION_MANAGE');
    const delegation = findOwn('EP-08-42', db, user, id);
    const isUpcoming = delegationStateOf(delegation, today()) === 'UPCOMING';
    if (!isUpcoming || delegatedStepCount(db, delegation, dayOf) > 0) {
      fail('EP-08-42', 409, 'MSG-34', { params: { doiTuong: 'Uỷ quyền', ten: '', trangThai: 'Đã phát sinh bước' } });
    }
    db.approvalDelegations = db.approvalDelegations.filter((candidate) => candidate.id !== delegation.id);
    saveDb();
  },
};
