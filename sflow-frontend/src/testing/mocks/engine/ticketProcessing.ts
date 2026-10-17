/**
 * Các thao tác xử lý bước đơn ngoài duyệt / từ chối / hiệu chỉnh của "máy chủ mock": chuyển tiếp (chèn bước mới), ghi đè
 * người giữ bước hoặc giao tay bước chờ phân công, nhận việc từ hàng đợi chung, trả việc về hàng đợi, xin chuyển việc và
 * quyết hai loại đề nghị. Như ticketFlow.ts: chỉ ghi dữ liệu, không kiểm quyền, không phát thông báo.
 */
import type { MockTicket, MockTicketStep, MockTransferRequest, MockUser, TenantDb } from '../model';
import { vietnamDateOf } from '../mockServer';

import { processedUserIds } from './assignment';
import { activeDelegationOf, isWorking } from './candidateResolver';
import { cancelTicket, closeStepTransferRequests, countedStepCount, currentStepOf, holdForAdmin, logAction, stepsOfTicket, touch, type StepActivation } from './ticketFlow';
import { MAX_TICKET_STEPS } from './ticketSteps';

const HOUR_MS = 3_600_000;

/**
 * Người nhận thật của một bước giao cho `target`: người được uỷ quyền nếu `target` đang đi vắng, người thay còn làm việc
 * và chưa từng xử lý đơn này (không thì vẫn giao `target`).
 */
function substituteOf(db: TenantDb, ticket: MockTicket, target: MockUser, at: number): { assignee: MockUser; delegatedFrom: MockUser | null } {
  const delegation = activeDelegationOf(db, target.id, vietnamDateOf(at));
  const substitute = delegation ? db.users.find((user) => user.id === delegation.toUserId) : undefined;
  const isValid = substitute && isWorking(substitute) && !processedUserIds(db, ticket.id).has(substitute.id) && substitute.id !== ticket.creatorUserId;
  if (substitute && isValid) return { assignee: substitute, delegatedFrom: target };
  return { assignee: target, delegatedFrom: null };
}

/** Dữ liệu chuyển tiếp một bước. */
export interface ForwardInput {
  /** Người đang giữ bước, người bấm chuyển tiếp. */
  actor: MockUser;
  /** Người nhận đã kiểm hợp lệ. */
  target: MockUser;
  /** Lý do chuyển tiếp. */
  reason: string;
  /** Hạn của bước mới, giờ; `null` = không đặt hạn. */
  slaHours: number | null;
  /** Quản trị doanh nghiệp nhận bước khi đơn vượt số bước tối đa. */
  adminId: number | null;
  /** Thời điểm, mili giây. */
  at: number;
}

/**
 * Chuyển tiếp hoặc trình cấp trên: bước hiện tại thành "đã chuyển tiếp", chèn một bước mới ngay sau giao cho người nhận
 * (đang uỷ quyền đi vắng thì giao người được uỷ quyền), đánh số lại các bước sau. Đơn vượt 7 bước thì bước mới giao quản
 * trị doanh nghiệp kèm cảnh báo cấu hình.
 * @returns bước mới cần báo người nhận.
 */
export function forwardStep(db: TenantDb, ticket: MockTicket, input: ForwardInput): StepActivation {
  const current = currentStepOf(db, ticket);
  if (!current) throw new Error(`Đơn ${ticket.id} không có bước hiện tại để chuyển tiếp`);
  const iso = new Date(input.at).toISOString();
  current.status = 'FORWARDED';
  current.completedAt = iso;
  closeStepTransferRequests(db, current.id, input.at);
  const { assignee, delegatedFrom } = substituteOf(db, ticket, input.target, input.at);
  logAction(db, ticket, {
    action: 'FORWARD',
    actorUserId: input.actor.id,
    stepId: current.id,
    onBehalfOfUserId: current.delegatedFromUserId,
    targetUserId: assignee.id,
    comment: input.reason,
    at: input.at,
  });

  for (const step of stepsOfTicket(db, ticket.id)) {
    if (step.stepNo > current.stepNo) step.stepNo += 1;
  }
  db.seq.ticketStep += 1;
  const created: MockTicketStep = {
    id: db.seq.ticketStep,
    ticketId: ticket.id,
    stepNo: current.stepNo + 1,
    workflowStepId: null,
    stepName: current.stepName,
    stepType: current.stepType,
    assigneeUserId: assignee.id,
    delegatedFromUserId: delegatedFrom?.id ?? null,
    assignedByRule: null,
    createdFrom: 'MANUAL_FORWARD',
    createdByUserId: input.actor.id,
    status: 'IN_PROGRESS',
    dueDate: input.slaHours === null ? null : new Date(input.at + input.slaHours * HOUR_MS).toISOString(),
    startedAt: iso,
    completedAt: null,
  };
  db.ticketSteps.push(created);
  ticket.currentStepId = created.id;
  ticket.dueDate = created.dueDate;
  touch(ticket, input.at);
  if (countedStepCount(db, ticket.id) > MAX_TICKET_STEPS) return holdForAdmin(ticket, created, input.adminId, input.at);
  return { step: created, configWarning: false, stepLimitExceeded: false };
}

/**
 * Ghi đè người giữ bước, hoặc giao tay bước đang chờ phân công: đổi người nhận, bước bắt đầu tính giờ lại cho người mới.
 * Đề nghị chuyển việc đang chờ của bước (nếu có) tự đóng vì việc đã có người mới.
 * @param reason lý do ghi đè; `null` khi giao tay lần đầu.
 * @returns người giữ cũ; `null` khi bước chưa có ai giữ (giao tay).
 */
export function reassignStep(db: TenantDb, ticket: MockTicket, step: MockTicketStep, actor: MockUser, target: MockUser, reason: string | null, at: number): number | null {
  const previousHolderId = step.assigneeUserId;
  const iso = new Date(at).toISOString();
  step.assigneeUserId = target.id;
  step.delegatedFromUserId = null;
  step.startedAt = iso;
  if (step.status === 'WAITING') {
    step.status = 'IN_PROGRESS';
    const definition = db.workflowSteps.find((candidate) => candidate.id === step.workflowStepId);
    if (definition?.slaHours) step.dueDate = new Date(at + definition.slaHours * HOUR_MS).toISOString();
    ticket.dueDate = step.dueDate;
  }
  closeStepTransferRequests(db, step.id, at);
  logAction(db, ticket, { action: 'REASSIGN', actorUserId: actor.id, stepId: step.id, targetUserId: target.id, comment: reason, at });
  touch(ticket, at);
  return previousHolderId;
}

/**
 * Nhận việc từ hàng đợi chung: bước thuộc về người nhận, bắt đầu tính giờ. Nhật ký ghi kèm danh sách ứng viên lúc đó để
 * về sau vẫn trả lời được "lúc ấy ai nhận được việc này" (nhóm ứng viên không lưu ở đâu khác).
 */
export function claimStep(db: TenantDb, ticket: MockTicket, step: MockTicketStep, actor: MockUser, candidates: MockUser[], at: number): void {
  step.assigneeUserId = actor.id;
  step.status = 'IN_PROGRESS';
  step.startedAt = new Date(at).toISOString();
  const names = candidates.map((user) => user.fullName).join(', ');
  logAction(db, ticket, { action: 'CLAIM', actorUserId: actor.id, stepId: step.id, targetUserId: actor.id, comment: `Ứng viên lúc nhận: ${names}`, at });
  touch(ticket, at);
}

/** Trả việc đã nhận mà chưa xử lý về hàng đợi chung. */
export function releaseStep(db: TenantDb, ticket: MockTicket, step: MockTicketStep, actor: MockUser, at: number): void {
  step.assigneeUserId = null;
  step.status = 'WAITING';
  step.startedAt = null;
  closeStepTransferRequests(db, step.id, at);
  logAction(db, ticket, { action: 'RELEASE', actorUserId: actor.id, stepId: step.id, at });
  touch(ticket, at);
}

/** Ghi một đề nghị chuyển việc đang chờ cho bước hiện tại; việc vẫn thuộc người đề nghị trong lúc chờ. */
export function createTransferRequest(
  db: TenantDb,
  ticket: MockTicket,
  step: MockTicketStep,
  requester: MockUser,
  proposedUserId: number | null,
  reason: string,
  at: number,
): MockTransferRequest {
  db.seq.transferRequest += 1;
  const request: MockTransferRequest = {
    id: db.seq.transferRequest,
    ticketStepId: step.id,
    requesterUserId: requester.id,
    proposedUserId,
    reason,
    status: 'PENDING',
    decidedByUserId: null,
    assignedUserId: null,
    decisionNote: null,
    decidedAt: null,
    createdAt: new Date(at).toISOString(),
  };
  db.ticketTransferRequests.push(request);
  logAction(db, ticket, { action: 'TRANSFER_REQUEST', actorUserId: requester.id, stepId: step.id, targetUserId: proposedUserId, comment: reason, at });
  touch(ticket, at);
  return request;
}

/** Ghi quyết định lên một đề nghị. */
function decide(request: { status: string; decidedByUserId: number | null; decisionNote: string | null; decidedAt: string | null }, status: 'APPROVED' | 'REJECTED', decider: MockUser, note: string | null, at: number): void {
  request.status = status;
  request.decidedByUserId = decider.id;
  request.decisionNote = note;
  request.decidedAt = new Date(at).toISOString();
}

/** Chấp thuận đề nghị chuyển việc trong một lần ghi: giao bước cho người nhận thực tế, đề nghị chuyển "đã chấp thuận". */
export function approveTransferRequest(db: TenantDb, ticket: MockTicket, request: MockTransferRequest, decider: MockUser, target: MockUser, note: string | null, at: number): void {
  const step = db.ticketSteps.find((candidate) => candidate.id === request.ticketStepId);
  if (!step) throw new Error(`Đề nghị chuyển việc ${request.id} trỏ tới bước ${request.ticketStepId} không tồn tại`);
  step.assigneeUserId = target.id;
  step.delegatedFromUserId = null;
  step.startedAt = new Date(at).toISOString();
  decide(request, 'APPROVED', decider, note, at);
  request.assignedUserId = target.id;
  logAction(db, ticket, { action: 'REASSIGN', actorUserId: decider.id, stepId: step.id, targetUserId: target.id, comment: note, at });
  touch(ticket, at);
}

/** Từ chối một đề nghị (chuyển việc hoặc huỷ đơn) kèm lý do — việc, đơn giữ nguyên. */
export function declineRequest(
  db: TenantDb,
  ticket: MockTicket,
  request: { status: string; decidedByUserId: number | null; decisionNote: string | null; decidedAt: string | null },
  stepId: number | null,
  decider: MockUser,
  reason: string,
  at: number,
): void {
  decide(request, 'REJECTED', decider, reason, at);
  logAction(db, ticket, { action: 'REQUEST_DECLINED', actorUserId: decider.id, stepId, comment: reason, at });
  touch(ticket, at);
}

/** Chấp thuận đề nghị huỷ: đơn huỷ ngay, các bước còn lại bỏ qua (huỷ đơn tự đóng mọi đề nghị đang chờ khác). */
export function approveCancelRequest(
  db: TenantDb,
  ticket: MockTicket,
  request: { status: string; decidedByUserId: number | null; decisionNote: string | null; decidedAt: string | null },
  decider: MockUser,
  note: string | null,
  at: number,
): void {
  decide(request, 'APPROVED', decider, note, at);
  cancelTicket(db, ticket, decider.id, note, at);
}
