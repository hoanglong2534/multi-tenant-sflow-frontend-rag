/**
 * Bộ điều hợp MOCK của phần xử lý bước đơn — cùng hành vi máy chủ thật: duyệt / hoàn tất (hết bước chưa xử lý thì đơn được
 * duyệt), từ chối, yêu cầu hiệu chỉnh (lần thứ tư đơn tự bị từ chối), chuyển tiếp với ba ràng buộc người nhận, ghi đè người
 * giữ bước và giao tay bước chờ phân công, xin chuyển việc, hàng đợi chung (nhóm ứng viên tính lại mỗi lần đọc), nhận và
 * trả việc. Mọi thao tác kiểm người giữ bước và số phiên bản dòng: người khác vừa quyết trước thì báo ai đã làm gì.
 * ticketMockApi.ts gộp các hàm này vào cổng đơn từ.
 */
import type { TicketApi } from '@/features/ticket/api/ticketApi';
import type { CandidatePerson, ForwardMode, QueueRow } from '@/features/ticket/types/ticket';

import { saveDb } from './db';
import { resolveCandidates } from './engine/candidateResolver';
import { fieldsOf } from './engine/formVersions';
import { completeCurrentStep, currentStepOf, rejectTicket, requestRevision, stepsOfTicket } from './engine/ticketFlow';
import {
  canRelease,
  canReassign,
  forwardCandidates,
  forwardRejectionOf,
  isAwaitingManualAssign,
  isInQueue,
  reassignCandidates,
  stepCandidates,
  transferCandidates,
  transferDeciderOf,
} from './engine/ticketPeople';
import { claimStep, createTransferRequest, forwardStep, reassignStep, releaseStep } from './engine/ticketProcessing';
import { overdueOf } from './engine/ticketScope';
import type { MockTenant, MockTicket, MockTicketStep, MockUser, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { pushNotification } from './notify';
import { matchesQuery, paginate } from './query';
import { activeAdminIds, permissionsOf } from './rbac';
import {
  announceActivation,
  codeOf,
  excerpt,
  failDecidedByOther,
  findVisibleTicket,
  formOf,
  mailTo,
  requiredPerson,
  requiredText,
  requireHolder,
  session,
  ticketLink,
  toDetail,
  userById,
  cleanText,
} from './ticketView';

/** Độ dài lý do của các thao tác xử lý, ký tự. */
const REASON_MIN = 5;
const REASON_MAX = 2000;
/** Hạn của bước do chuyển tiếp, giờ. */
const SLA_MIN_HOURS = 1;
const SLA_MAX_HOURS = 8760;
const DAY_MS = 86_400_000;
/** Thứ tự độ ưu tiên khi sắp hàng đợi, khẩn lớn nhất. */
const PRIORITY_RANK = { LOW: 0, NORMAL: 1, HIGH: 2, URGENT: 3 } as const;

// ─── Thông báo ───

/**
 * Báo người gửi đơn được duyệt: duyệt xong một bước (kèm tên người duyệt, tên bước) hoặc đơn đã hoàn tất (kèm số ngày xử
 * lý và thư báo hoàn tất).
 * @param step bước vừa duyệt; `null` khi đơn đã hoàn tất.
 */
export function notifyTicketApproved(db: TenantDb, tenant: MockTenant, ticket: MockTicket, step: { approverName: string; stepName: string } | null): void {
  const creator = userById(db, ticket.creatorUserId);
  if (!creator) return;
  if (step) {
    pushNotification(db, { userId: creator.id, type: 'TICKET_APPROVED', params: { maDon: codeOf(ticket), hoTen: step.approverName, tenBuoc: step.stepName }, link: ticketLink(ticket) });
    return;
  }
  const submitted = ticket.submittedAt ? Date.parse(ticket.submittedAt) : Date.now();
  const days = Math.max(1, Math.ceil((Date.now() - submitted) / DAY_MS));
  pushNotification(db, { userId: creator.id, type: 'TICKET_APPROVED', contentKey: 'contentCompleted', params: { maDon: codeOf(ticket), n: days }, link: ticketLink(ticket) });
  mailTo(tenant, creator, 'MAIL-04', `Đơn ${codeOf(ticket)} đã được duyệt`);
}

/** Báo người gửi đơn bị từ chối, kèm lý do và thư. */
function notifyRejected(db: TenantDb, tenant: MockTenant, ticket: MockTicket, actor: MockUser, stepName: string, reason: string): void {
  const creator = userById(db, ticket.creatorUserId);
  if (!creator) return;
  pushNotification(db, {
    userId: creator.id,
    type: 'TICKET_REJECTED',
    params: { maDon: codeOf(ticket), hoTen: actor.fullName, tenBuoc: stepName, trich100KyTuDau: excerpt(reason) },
    link: ticketLink(ticket),
  });
  mailTo(tenant, creator, 'MAIL-05', `Đơn ${codeOf(ticket)} bị từ chối`);
}

// ─── Người trong ô chọn ───

/** Một người kèm đơn vị, chức danh, số việc đang tồn. */
function toCandidate(db: TenantDb, tenantCode: string, user: MockUser): CandidatePerson {
  return {
    ...requiredPerson(db, tenantCode, user.id),
    departmentName: db.departments.find((department) => department.id === user.departmentId)?.name ?? null,
    positionName: db.positions.find((position) => position.id === user.positionId)?.name ?? null,
    openStepCount: db.ticketSteps.filter((step) => step.assigneeUserId === user.id && (step.status === 'WAITING' || step.status === 'IN_PROGRESS')).length,
  };
}

/** Lọc người theo họ tên rồi đổi sang dạng ô chọn. */
function searchPeople(db: TenantDb, tenantCode: string, users: MockUser[], q: string | undefined): CandidatePerson[] {
  return users.filter((user) => !q || matchesQuery(q, `${user.fullName} ${user.username}`)).map((user) => toCandidate(db, tenantCode, user));
}

// ─── Hàng đợi ───

/** Lúc bước vào hàng đợi: lần trả việc gần nhất, không có thì lúc bước trước xong, không có nữa thì lúc gửi đơn. */
function enteredQueueAt(db: TenantDb, ticket: MockTicket, step: MockTicketStep): string {
  const release = [...db.ticketLogs].reverse().find((log) => log.ticketStepId === step.id && log.action === 'RELEASE');
  if (release) return release.actionDate;
  const previous = stepsOfTicket(db, ticket.id)
    .filter((candidate) => candidate.stepNo < step.stepNo && candidate.completedAt !== null)
    .map((candidate) => candidate.completedAt as string)
    .sort()
    .pop();
  return previous ?? ticket.submittedAt ?? ticket.updatedAt;
}

/** Tóm tắt nội dung một dòng: giá trị của trường chữ đầu tiên có dữ liệu. */
function summaryOf(db: TenantDb, ticket: MockTicket): string | null {
  const textField = fieldsOf(db, ticket.formId).find((field) => {
    const value = ticket.values[field.fieldKey];
    return (field.fieldType === 'TEXT' || field.fieldType === 'TEXTAREA') && typeof value === 'string' && value.length > 0;
  });
  return textField ? String(ticket.values[textField.fieldKey]) : null;
}

/** Thứ tự cố định của hàng đợi: quá hạn lên đầu, rồi hạn gần nhất, rồi ưu tiên giảm dần, rồi vào hàng đợi sớm hơn. */
function compareQueue(a: QueueRow, b: QueueRow): number {
  const overdueA = a.overdue === 'OVERDUE' ? 0 : 1;
  const overdueB = b.overdue === 'OVERDUE' ? 0 : 1;
  if (overdueA !== overdueB) return overdueA - overdueB;
  const dueA = a.dueDate ?? '9999';
  const dueB = b.dueDate ?? '9999';
  if (dueA !== dueB) return dueA.localeCompare(dueB);
  if (a.priority !== b.priority) return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  return a.enteredAt.localeCompare(b.enteredAt);
}

/** Các bước quy trình dùng hàng đợi chung mà người này thuộc nhóm (giải theo cách xác định người xử lý). */
function queueDefinitionsOf(db: TenantDb, user: MockUser) {
  return db.workflowSteps.filter((definition) => {
    const workflow = db.workflows.find((candidate) => candidate.id === definition.workflowId);
    if (workflow?.status !== 'PUBLISHED' || definition.assignmentRuleType !== 'QUEUE') return false;
    return resolveCandidates(db, definition, null).some((candidate) => candidate.id === user.id);
  });
}

/** Các việc chưa có người nhận mà người này thuộc nhóm ứng viên, kèm bước. */
function queueItemsOf(db: TenantDb, tenantCode: string, user: MockUser, now: number): QueueRow[] {
  const rows: QueueRow[] = [];
  for (const ticket of db.tickets) {
    const step = currentStepOf(db, ticket);
    if (ticket.status !== 'PENDING' || !step || !isInQueue(step)) continue;
    const candidates = stepCandidates(db, ticket, step);
    if (!candidates.some((candidate) => candidate.id === user.id)) continue;
    const definition = db.workflowSteps.find((candidate) => candidate.id === step.workflowStepId);
    const department = db.departments.find((candidate) => candidate.id === definition?.handlingDepartmentId);
    rows.push({
      ticketId: ticket.id,
      ticketCode: codeOf(ticket),
      version: ticket.version,
      formName: formOf(db, ticket).formName,
      creator: requiredPerson(db, tenantCode, ticket.creatorUserId),
      submittedAt: ticket.submittedAt,
      enteredAt: enteredQueueAt(db, ticket, step),
      stepName: step.stepName,
      department: department ? { id: department.id, name: department.name } : null,
      summary: summaryOf(db, ticket),
      dueDate: step.dueDate,
      overdue: overdueOf(db, ticket, now),
      priority: ticket.priority,
      candidateCount: candidates.length,
    });
  }
  return rows;
}

// ─── Kiểm dữ liệu vào ───

/** Người nhận theo khoá; không có hoặc đã nghỉ → 400 trỏ ô người nhận. */
function targetUser(endpoint: Parameters<typeof fail>[0], db: TenantDb, userId: number | null | undefined): MockUser {
  const target = userById(db, userId);
  if (!target) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'toUserId', message: '' }] });
  return target;
}

/** Hạn của bước chuyển tiếp: bỏ trống → không đặt hạn; số nguyên ngoài 1–8760 → 400. */
function cleanSlaHours(raw: number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (!Number.isInteger(raw) || raw < SLA_MIN_HOURS || raw > SLA_MAX_HOURS) {
    fail('EP-08-20', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'slaHours', message: '' }] });
  }
  return raw;
}

/** Bước hiện tại của đơn đang chờ khi người gọi là người giữ — dùng cho các ô chọn (không kiểm số phiên bản dòng). */
function holderStep(endpoint: Parameters<typeof fail>[0], db: TenantDb, user: MockUser, ticket: MockTicket): MockTicketStep {
  return requireHolder(endpoint, db, user, ticket, ticket.version);
}

/** Người khác đã nhận bước hàng đợi hiện tại của đơn; `undefined` khi bước còn trống hoặc không phải bước hàng đợi. */
function claimedByOther(db: TenantDb, user: MockUser, ticketId: number): MockUser | undefined {
  const ticket = db.tickets.find((candidate) => candidate.id === ticketId);
  const step = ticket ? currentStepOf(db, ticket) : undefined;
  if (!step || step.assignedByRule !== 'QUEUE' || step.assigneeUserId === null || step.assigneeUserId === user.id) return undefined;
  return userById(db, step.assigneeUserId);
}

/** Phần xử lý bước của cổng đơn từ. */
export const ticketProcessMockApi: Pick<
  TicketApi,
  | 'approveStep'
  | 'rejectTicket'
  | 'requestRevision'
  | 'getForwardCandidates'
  | 'forwardStep'
  | 'getReassignCandidates'
  | 'reassignStep'
  | 'getTransferCandidates'
  | 'requestTransfer'
  | 'getQueue'
  | 'claimStep'
  | 'releaseStep'
> = {
  async approveStep(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-16', 'TICKET_APPROVE', 'TICKET_PROCESS');
    const ticket = findVisibleTicket('EP-08-16', db, user, id);
    const step = requireHolder('EP-08-16', db, user, ticket, input.version);
    const needed = step.stepType === 'APPROVAL' ? 'TICKET_APPROVE' : 'TICKET_PROCESS';
    if (!permissionsOf(db, user).includes(needed)) fail('EP-08-16', 403, 'MSG-30');
    const comment = cleanText('EP-08-16', input.comment, 0, REASON_MAX, 'comment');
    const activation = completeCurrentStep(db, ticket, user.id, comment, Date.now());
    if (activation) {
      announceActivation(db, tenant, ticket, activation);
      notifyTicketApproved(db, tenant, ticket, { approverName: user.fullName, stepName: step.stepName });
    } else {
      notifyTicketApproved(db, tenant, ticket, null);
    }
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async rejectTicket(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-17', 'TICKET_APPROVE');
    const ticket = findVisibleTicket('EP-08-17', db, user, id);
    const step = requireHolder('EP-08-17', db, user, ticket, input.version);
    const reason = requiredText('EP-08-17', input.reason, REASON_MIN, REASON_MAX);
    rejectTicket(db, ticket, user.id, reason, Date.now());
    notifyRejected(db, tenant, ticket, user, step.stepName, reason);
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async requestRevision(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-18', 'TICKET_APPROVE');
    const ticket = findVisibleTicket('EP-08-18', db, user, id);
    const step = requireHolder('EP-08-18', db, user, ticket, input.version);
    const reason = requiredText('EP-08-18', input.reason, REASON_MIN, REASON_MAX);
    const outcome = requestRevision(db, ticket, user.id, reason, Date.now());
    if (outcome === 'REJECTED') {
      notifyRejected(db, tenant, ticket, user, step.stepName, reason);
    } else {
      const creator = userById(db, ticket.creatorUserId);
      if (creator) {
        pushNotification(db, {
          userId: creator.id,
          type: 'TICKET_REVISION',
          params: { maDon: codeOf(ticket), hoTen: user.fullName, trich100KyTuDau: excerpt(reason), soLanConLai: Math.max(0, 3 - ticket.revisionCount) },
          link: `${ticketLink(ticket)}/revise`,
        });
        mailTo(tenant, creator, 'MAIL-06', `Đơn ${codeOf(ticket)} cần hiệu chỉnh`);
      }
    }
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async getForwardCandidates(id, mode, q) {
    await delay();
    const { db, user, tenant } = session('EP-08-19', 'TICKET_FORWARD');
    const ticket = findVisibleTicket('EP-08-19', db, user, id);
    holderStep('EP-08-19', db, user, ticket);
    const forwardMode: ForwardMode = mode === 'ESCALATE' ? 'ESCALATE' : 'ANY';
    return searchPeople(db, tenant.code, forwardCandidates(db, ticket, user, forwardMode), q);
  },

  async forwardStep(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-20', 'TICKET_FORWARD');
    const ticket = findVisibleTicket('EP-08-20', db, user, id);
    requireHolder('EP-08-20', db, user, ticket, input.version);
    const mode: ForwardMode = input.mode === 'ESCALATE' ? 'ESCALATE' : 'ANY';
    const target = targetUser('EP-08-20', db, input.toUserId);
    const reason = requiredText('EP-08-20', input.reason, REASON_MIN, REASON_MAX);
    const slaHours = cleanSlaHours(input.slaHours);
    const rejection = forwardRejectionOf(db, ticket, user, target, mode);
    if (rejection?.code === 'MSG-98') fail('EP-08-20', 422, 'MSG-98', { params: { hoTen: target.fullName, tenBuoc: rejection.stepName } });
    if (rejection?.code === 'MSG-99') fail('EP-08-20', 422, 'MSG-99', { params: { hoTen: target.fullName } });
    if (rejection) fail('EP-08-20', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'toUserId', message: '' }] });
    const activation = forwardStep(db, ticket, { actor: user, target, reason, slaHours, adminId: activeAdminIds(db)[0] ?? null, at: Date.now() });
    announceActivation(db, tenant, ticket, activation);
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async getReassignCandidates(id, q) {
    await delay();
    const { db, user, tenant } = session('EP-08-21', 'TICKET_REASSIGN');
    const ticket = findVisibleTicket('EP-08-21', db, user, id);
    const step = currentStepOf(db, ticket);
    if (!step || !canReassign(db, user, ticket, step)) fail('EP-08-21', 403, 'MSG-30');
    return searchPeople(db, tenant.code, reassignCandidates(db, user, ticket, step), q);
  },

  async reassignStep(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-22', 'TICKET_REASSIGN');
    const ticket = findVisibleTicket('EP-08-22', db, user, id);
    const step = currentStepOf(db, ticket);
    if (ticket.status !== 'PENDING' || !step || input.version !== ticket.version) failDecidedByOther('EP-08-22', db, ticket);
    if (!canReassign(db, user, ticket, step)) fail('EP-08-22', 403, 'MSG-30');
    const isManual = isAwaitingManualAssign(step);
    // Giao tay lần đầu chưa có ai để ghi đè nên lý do là tuỳ chọn; ghi đè người đang giữ thì bắt buộc lý do
    const reason = isManual ? cleanText('EP-08-22', input.reason, 0, REASON_MAX) : requiredText('EP-08-22', input.reason, REASON_MIN, REASON_MAX);
    const target = targetUser('EP-08-22', db, input.toUserId);
    if (!reassignCandidates(db, user, ticket, step).some((candidate) => candidate.id === target.id)) {
      fail('EP-08-22', 422, 'MSG-100', { params: { hoTen: target.fullName } });
    }
    const previousHolderId = reassignStep(db, ticket, step, user, target, reason, Date.now());
    announceActivation(db, tenant, ticket, { step, configWarning: false, stepLimitExceeded: false });
    if (previousHolderId !== null) {
      pushNotification(db, {
        userId: previousHolderId,
        type: 'REQUEST_DECIDED',
        contentKey: 'contentTransferApproved',
        params: { loaiDeNghi: 'chuyển việc', maDon: codeOf(ticket), ketQua: 'thực hiện', hoTen: user.fullName, hoTenNguoiNhan: target.fullName },
        link: ticketLink(ticket),
      });
    }
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async getTransferCandidates(id, q) {
    await delay();
    const { db, user, tenant } = session('EP-08-25');
    const ticket = findVisibleTicket('EP-08-25', db, user, id);
    holderStep('EP-08-25', db, user, ticket);
    return searchPeople(db, tenant.code, transferCandidates(db, user), q);
  },

  async requestTransfer(id, input) {
    await delay();
    const { db, user } = session('EP-08-26');
    const ticket = findVisibleTicket('EP-08-26', db, user, id);
    const step = holderStep('EP-08-26', db, user, ticket);
    const reason = requiredText('EP-08-26', input.reason, REASON_MIN, REASON_MAX);
    const decider = transferDeciderOf(db, user);
    if (!decider) fail('EP-08-26', 422, 'MSG-103');
    if (db.ticketTransferRequests.some((request) => request.ticketStepId === step.id && request.status === 'PENDING')) {
      fail('EP-08-26', 422, 'MSG-115', { params: { hoTen: decider.fullName } });
    }
    const proposed = input.proposedUserId === null ? null : userById(db, input.proposedUserId);
    if (input.proposedUserId !== null && !transferCandidates(db, user).some((candidate) => candidate.id === proposed?.id)) {
      fail('EP-08-26', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'proposedUserId', message: '' }] });
    }
    createTransferRequest(db, ticket, step, user, proposed?.id ?? null, reason, Date.now());
    pushNotification(db, {
      userId: decider.id,
      type: 'TRANSFER_REQUESTED',
      params: { hoTen: user.fullName, maDon: codeOf(ticket), tenBuoc: step.stepName, nguoiDeXuat: proposed?.fullName ?? 'để bạn chọn', trich100KyTuDau: excerpt(reason) },
      link: '/requests',
    });
    saveDb();
  },

  async getQueue({ departmentId, formId, nearDueOnly, page, size }) {
    await delay();
    const { db, user, tenant } = session('EP-08-28', 'TICKET_PROCESS');
    const now = Date.now();
    const definitions = queueDefinitionsOf(db, user);
    const all = queueItemsOf(db, tenant.code, user, now);
    const formCodes = formId?.length ? new Set(db.formTemplates.filter((form) => formId.includes(form.id)).map((form) => form.formCode)) : null;
    const rows = all.filter((row) => {
      if (departmentId?.length && (row.department === null || !departmentId.includes(row.department.id))) return false;
      const ticket = db.tickets.find((candidate) => candidate.id === row.ticketId);
      if (formCodes && (!ticket || !formCodes.has(formOf(db, ticket).formCode))) return false;
      return !nearDueOnly || row.overdue !== null;
    });
    const result = paginate('EP-08-28', [...rows].sort(compareQueue), { page, size }, {}, null);

    const departmentIds = new Set(definitions.map((definition) => definition.handlingDepartmentId).filter((value): value is number => value !== null));
    const departments = db.departments.filter((department) => departmentIds.has(department.id)).map((department) => ({ id: department.id, name: department.name }));
    const formMap = new Map<string, { id: number; formName: string }>();
    for (const row of all) {
      const ticket = db.tickets.find((candidate) => candidate.id === row.ticketId);
      if (ticket) formMap.set(formOf(db, ticket).formCode, { id: ticket.formId, formName: row.formName });
    }
    return { ...result, filters: { departments, forms: [...formMap.values()], isQueueMember: definitions.length > 0 } };
  },

  async claimStep(id, version) {
    await delay();
    const { db, user, tenant } = session('EP-08-29', 'TICKET_PROCESS');
    // Người khác vừa nhận việc thì người thua không còn thấy đơn — báo tên người đã nhận trước khi kiểm phạm vi xem
    const claimedBy = claimedByOther(db, user, id);
    if (claimedBy) fail('EP-08-29', 409, 'MSG-97', { params: { hoTen: claimedBy.fullName } });
    const ticket = findVisibleTicket('EP-08-29', db, user, id);
    const step = currentStepOf(db, ticket);
    // Máy chủ thật khoá dòng bước khi nhận — hai người bấm cùng lúc thì người sau thấy bước đã có chủ
    if (ticket.status !== 'PENDING' || !step || !isInQueue(step)) {
      const holder = userById(db, step?.assigneeUserId);
      if (holder) fail('EP-08-29', 409, 'MSG-97', { params: { hoTen: holder.fullName } });
      failDecidedByOther('EP-08-29', db, ticket);
    }
    if (version !== ticket.version) failDecidedByOther('EP-08-29', db, ticket);
    const candidates = stepCandidates(db, ticket, step);
    if (!candidates.some((candidate) => candidate.id === user.id)) fail('EP-08-29', 403, 'MSG-30');
    claimStep(db, ticket, step, user, candidates, Date.now());
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async releaseStep(id, version) {
    await delay();
    const { db, user, tenant } = session('EP-08-30', 'TICKET_PROCESS');
    const ticket = findVisibleTicket('EP-08-30', db, user, id);
    const step = requireHolder('EP-08-30', db, user, ticket, version);
    if (!canRelease(db, step)) failDecidedByOther('EP-08-30', db, ticket);
    releaseStep(db, ticket, step, user, Date.now());
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },
};
