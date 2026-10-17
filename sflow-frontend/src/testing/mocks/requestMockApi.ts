/**
 * Bộ điều hợp MOCK của đề nghị chờ một người quyết — cùng hành vi máy chủ thật: đề nghị chuyển việc do trưởng đơn vị gần
 * nhất của người đề nghị quyết (chỉ giao cho người trong đơn vị mình phụ trách), đề nghị huỷ đơn do người đang giữ bước hiện
 * tại quyết. Đề nghị đã được quyết thì lần quyết sau báo ai đã quyết, lúc nào. Mỗi quyết định ghi vào nhật ký đơn và báo
 * người đề nghị.
 */
import type { RequestApi } from '@/features/ticket/api/requestApi';
import type { CancelRequestRow, RequestListQuery, TransferRequestRow } from '@/features/ticket/types/request';
import type { EndpointCode } from '@/lib/api/envelope';

import { saveDb } from './db';
import { currentStepOf, stepsOfTicket } from './engine/ticketFlow';
import { reassignCandidates, transferDeciderOf, withLoad } from './engine/ticketPeople';
import { approveCancelRequest, approveTransferRequest, declineRequest } from './engine/ticketProcessing';
import { managedDepartmentTree } from './engine/ticketScope';
import type { MockCancelRequest, MockTicket, MockTransferRequest, MockUser, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { pushNotification } from './notify';
import { paginate } from './query';
import {
  announceActivation,
  cleanText,
  codeOf,
  displayDateTime,
  excerpt,
  formOf,
  personOf,
  requiredPerson,
  requiredText,
  session,
  ticketLink,
  userById,
} from './ticketView';

/** Độ dài lý do từ chối, ký tự. */
const REASON_MIN = 5;
const REASON_MAX = 2000;
/** Độ dài tối đa ghi chú khi chấp thuận, ký tự. */
const NOTE_MAX = 500;

/** Đơn của một bước. */
function ticketOfStep(db: TenantDb, stepId: number): MockTicket | undefined {
  const step = db.ticketSteps.find((candidate) => candidate.id === stepId);
  return db.tickets.find((ticket) => ticket.id === step?.ticketId);
}

/** Đơn liên quan rút gọn. */
function ticketRef(db: TenantDb, ticket: MockTicket) {
  return { id: ticket.id, ticketCode: codeOf(ticket), formName: formOf(db, ticket).formName };
}

/** `true` khi đề nghị thuộc tab đang xem: đang chờ, hoặc đã chấp thuận / từ chối (đề nghị tự đóng không hiện). */
function inTab(status: string, tab: RequestListQuery['status']): boolean {
  if (tab === 'PENDING') return status === 'PENDING';
  return status === 'APPROVED' || status === 'REJECTED';
}

/** Sắp tab đang chờ theo lúc gửi tăng dần (chờ lâu nhất lên đầu), tab đã quyết giảm dần. */
function byCreatedAt<T extends { createdAt: string }>(rows: T[], tab: RequestListQuery['status']): T[] {
  const sorted = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return tab === 'PENDING' ? sorted : sorted.reverse();
}

/** Báo 409 "đề nghị đã được quyết" kèm người quyết, kết quả, lúc quyết. */
function failAlreadyDecided(endpoint: EndpointCode, db: TenantDb, request: { status: string; decidedByUserId: number | null; decidedAt: string | null }): never {
  const decider = userById(db, request.decidedByUserId);
  fail(endpoint, 409, 'MSG-105', {
    params: {
      hoTen: decider?.fullName ?? '',
      chapThuanTuChoi: request.status === 'APPROVED' ? 'chấp thuận' : 'từ chối',
      thoiDiem: request.decidedAt ? displayDateTime(request.decidedAt) : '',
    },
  });
}

/** Báo người đề nghị kết quả quyết định. */
function notifyDecision(
  db: TenantDb,
  ticket: MockTicket,
  requesterId: number,
  input: { kind: 'chuyển việc' | 'huỷ'; approved: boolean; decider: MockUser; reason?: string | null; receiver?: MockUser },
): void {
  const { kind, approved, decider } = input;
  let contentKey = 'contentRejected';
  if (approved) contentKey = kind === 'huỷ' ? 'contentCancelApproved' : 'contentTransferApproved';
  pushNotification(db, {
    userId: requesterId,
    type: 'REQUEST_DECIDED',
    contentKey,
    params: {
      loaiDeNghi: kind,
      maDon: codeOf(ticket),
      ketQua: approved ? 'chấp thuận' : 'từ chối',
      hoTen: decider.fullName,
      hoTenNguoiNhan: input.receiver?.fullName ?? '',
      trich100KyTuDau: excerpt(input.reason ?? null),
    },
    link: ticketLink(ticket),
  });
}

// ─── Đề nghị chuyển việc ───

/** `true` khi người này là người quyết của đề nghị chuyển việc (trưởng đơn vị gần nhất của người đề nghị). */
function isTransferDecider(db: TenantDb, user: MockUser, request: MockTransferRequest): boolean {
  const requester = userById(db, request.requesterUserId);
  return requester !== undefined && transferDeciderOf(db, requester)?.id === user.id;
}

/** Một dòng đề nghị chuyển việc. */
function toTransferRow(db: TenantDb, tenantCode: string, request: MockTransferRequest, ticket: MockTicket): TransferRequestRow {
  const step = db.ticketSteps.find((candidate) => candidate.id === request.ticketStepId);
  const proposed = userById(db, request.proposedUserId);
  const proposedLoad = proposed ? withLoad(db, [proposed])[0] : undefined;
  return {
    id: request.id,
    ticket: ticketRef(db, ticket),
    step: { id: request.ticketStepId, stepNo: step?.stepNo ?? 0, stepName: step?.stepName ?? '' },
    requester: requiredPerson(db, tenantCode, request.requesterUserId),
    proposedUser:
      proposed && proposedLoad
        ? {
            ...requiredPerson(db, tenantCode, proposed.id),
            departmentName: db.departments.find((department) => department.id === proposed.departmentId)?.name ?? null,
            positionName: db.positions.find((position) => position.id === proposed.positionId)?.name ?? null,
            openStepCount: proposedLoad.openStepCount,
          }
        : null,
    assignedUser: personOf(db, tenantCode, request.assignedUserId),
    reason: request.reason,
    createdAt: request.createdAt,
    status: request.status,
    decidedBy: personOf(db, tenantCode, request.decidedByUserId),
    decisionNote: request.decisionNote,
    decidedAt: request.decidedAt,
  };
}

/** Tìm đề nghị chuyển việc người gọi được quyết; không có → "không tìm thấy"; không phải người quyết → 403. */
function findTransfer(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): { request: MockTransferRequest; ticket: MockTicket } {
  const request = db.ticketTransferRequests.find((candidate) => candidate.id === id);
  const ticket = request ? ticketOfStep(db, request.ticketStepId) : undefined;
  if (!request || !ticket) fail(endpoint, 404, 'MSG-32');
  if (request.status !== 'PENDING') failAlreadyDecided(endpoint, db, request);
  if (!isTransferDecider(db, user, request)) fail(endpoint, 403, 'MSG-30');
  return { request, ticket };
}

// ─── Đề nghị huỷ đơn ───

/** Một dòng đề nghị huỷ đơn. */
function toCancelRow(db: TenantDb, tenantCode: string, request: MockCancelRequest, ticket: MockTicket): CancelRequestRow {
  const steps = stepsOfTicket(db, ticket.id);
  const current = currentStepOf(db, ticket);
  return {
    id: request.id,
    ticket: ticketRef(db, ticket),
    requester: requiredPerson(db, tenantCode, request.requesterUserId),
    processedSteps: steps.filter((step) => step.status === 'DONE').length,
    remainingSteps: steps.filter((step) => step.status === 'WAITING' || step.status === 'IN_PROGRESS').length,
    holderStepNo: current?.stepNo ?? null,
    reason: request.reason,
    createdAt: request.createdAt,
    status: request.status,
    decidedBy: personOf(db, tenantCode, request.decidedByUserId),
    decisionNote: request.decisionNote,
    decidedAt: request.decidedAt,
  };
}

/** `true` khi người này đang giữ bước hiện tại của đơn — người quyết đề nghị huỷ. */
function holdsCurrentStep(db: TenantDb, user: MockUser, ticket: MockTicket): boolean {
  const current = currentStepOf(db, ticket);
  return ticket.status === 'PENDING' && current?.assigneeUserId === user.id;
}

/** Tìm đề nghị huỷ người gọi được quyết; không có → "không tìm thấy"; không giữ đơn → 403. */
function findCancel(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): { request: MockCancelRequest; ticket: MockTicket } {
  const request = db.ticketCancelRequests.find((candidate) => candidate.id === id);
  const ticket = db.tickets.find((candidate) => candidate.id === request?.ticketId);
  if (!request || !ticket) fail(endpoint, 404, 'MSG-32');
  if (request.status !== 'PENDING') failAlreadyDecided(endpoint, db, request);
  if (!holdsCurrentStep(db, user, ticket)) fail(endpoint, 403, 'MSG-30');
  return { request, ticket };
}

/** Bộ điều hợp mock của cổng đề nghị. */
export const requestMockApi: RequestApi = {
  async listTransferRequests(query) {
    await delay();
    const { db, user, tenant } = session('EP-08-31', 'TICKET_REASSIGN');
    const rows: TransferRequestRow[] = [];
    for (const request of db.ticketTransferRequests) {
      if (!inTab(request.status, query.status)) continue;
      const mine = query.status === 'PENDING' ? isTransferDecider(db, user, request) : request.decidedByUserId === user.id;
      const ticket = ticketOfStep(db, request.ticketStepId);
      if (mine && ticket) rows.push(toTransferRow(db, tenant.code, request, ticket));
    }
    return paginate('EP-08-31', byCreatedAt(rows, query.status), query, {}, null);
  },

  async approveTransferRequest(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-32', 'TICKET_REASSIGN');
    const { request, ticket } = findTransfer('EP-08-32', db, user, id);
    const note = cleanText('EP-08-32', input.note, 0, NOTE_MAX, 'note');
    const target = userById(db, input.toUserId);
    const step = db.ticketSteps.find((candidate) => candidate.id === request.ticketStepId);
    if (!target || !step) fail('EP-08-32', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'toUserId', message: '' }] });
    const inManagedUnit = target.departmentId !== null && managedDepartmentTree(db, user.id).has(target.departmentId);
    if (!inManagedUnit || !reassignCandidates(db, user, ticket, step).some((candidate) => candidate.id === target.id)) {
      fail('EP-08-32', 422, 'MSG-100', { params: { hoTen: target.fullName } });
    }
    approveTransferRequest(db, ticket, request, user, target, note, Date.now());
    announceActivation(db, tenant, ticket, { step, configWarning: false, stepLimitExceeded: false });
    notifyDecision(db, ticket, request.requesterUserId, { kind: 'chuyển việc', approved: true, decider: user, receiver: target });
    saveDb();
  },

  async rejectTransferRequest(id, reason) {
    await delay();
    const { db, user } = session('EP-08-33', 'TICKET_REASSIGN');
    const { request, ticket } = findTransfer('EP-08-33', db, user, id);
    const text = requiredText('EP-08-33', reason, REASON_MIN, REASON_MAX);
    declineRequest(db, ticket, request, request.ticketStepId, user, text, Date.now());
    notifyDecision(db, ticket, request.requesterUserId, { kind: 'chuyển việc', approved: false, decider: user, reason: text });
    saveDb();
  },

  async listCancelRequests(query) {
    await delay();
    const { db, user, tenant } = session('EP-08-34', 'TICKET_CANCEL');
    const rows: CancelRequestRow[] = [];
    for (const request of db.ticketCancelRequests) {
      if (!inTab(request.status, query.status)) continue;
      const ticket = db.tickets.find((candidate) => candidate.id === request.ticketId);
      if (!ticket) continue;
      const mine = query.status === 'PENDING' ? holdsCurrentStep(db, user, ticket) : request.decidedByUserId === user.id;
      if (mine) rows.push(toCancelRow(db, tenant.code, request, ticket));
    }
    return paginate('EP-08-34', byCreatedAt(rows, query.status), query, {}, null);
  },

  async approveCancelRequest(id, note) {
    await delay();
    const { db, user } = session('EP-08-35', 'TICKET_CANCEL');
    const { request, ticket } = findCancel('EP-08-35', db, user, id);
    const text = cleanText('EP-08-35', note, 0, NOTE_MAX, 'note');
    approveCancelRequest(db, ticket, request, user, text, Date.now());
    notifyDecision(db, ticket, request.requesterUserId, { kind: 'huỷ', approved: true, decider: user });
    saveDb();
  },

  async rejectCancelRequest(id, reason) {
    await delay();
    const { db, user } = session('EP-08-36', 'TICKET_CANCEL');
    const { request, ticket } = findCancel('EP-08-36', db, user, id);
    const text = requiredText('EP-08-36', reason, REASON_MIN, REASON_MAX);
    declineRequest(db, ticket, request, ticket.currentStepId, user, text, Date.now());
    notifyDecision(db, ticket, request.requesterUserId, { kind: 'huỷ', approved: false, decider: user, reason: text });
    saveDb();
  },
};
