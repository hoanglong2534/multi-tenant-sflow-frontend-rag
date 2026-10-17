/**
 * Các bước chuyển trạng thái của đơn trong "máy chủ mock": gửi (mã đơn, sinh bước, giao bước đầu), kích hoạt bước kế,
 * duyệt xong một bước, từ chối, yêu cầu hiệu chỉnh, gửi lại, huỷ, thu hồi. Chỉ ghi dữ liệu đơn — không phát thông báo, không
 * kiểm quyền: bộ điều hợp API (ticketMockApi.ts) kiểm rồi gọi các hàm này, dữ liệu mẫu cũng dựng đơn bằng chính các hàm này.
 */
import type { ApprovalAction } from '@/types/enums';

import type { MockTicket, MockTicketLog, MockTicketStep, MockTicketValue, TenantDb } from '../model';
import { vietnamDateOf } from '../mockServer';

import { assignStep } from './assignment';
import { nextTicketCode } from './ticketCodes';
import { createTicketSteps, MAX_TICKET_STEPS, planSteps } from './ticketSteps';

const HOUR_MS = 3_600_000;

/** Một sự kiện giao việc cần báo cho người nhận sau khi ghi xong. */
export interface StepActivation {
  /** Bước vừa được kích hoạt. */
  step: MockTicketStep;
  /** `true` khi bước rơi về quản trị doanh nghiệp vì không ai hợp lệ hoặc đơn quá số bước. */
  configWarning: boolean;
  /** `true` khi đơn có nhiều hơn số bước tối đa và dừng chờ quản trị can thiệp. */
  stepLimitExceeded: boolean;
}

/** Kết quả gửi đơn. */
export type SubmitOutcome =
  | { ok: true; activation: StepActivation | null }
  /** Mẫu đơn đã dùng hết 9999 số thứ tự của tháng. */
  | { ok: false; reason: 'CODE_EXHAUSTED' };

/** Ghi một dòng nhật ký xử lý đơn. */
export function logAction(
  db: TenantDb,
  ticket: MockTicket,
  input: { action: ApprovalAction; actorUserId: number; stepId?: number | null; onBehalfOfUserId?: number | null; comment?: string | null; at: number },
): MockTicketLog {
  db.seq.ticketLog += 1;
  const log: MockTicketLog = {
    id: db.seq.ticketLog,
    ticketId: ticket.id,
    ticketStepId: input.stepId ?? null,
    submissionRound: ticket.submissionRound,
    actorUserId: input.actorUserId,
    onBehalfOfUserId: input.onBehalfOfUserId ?? null,
    action: input.action,
    comment: input.comment ?? null,
    actionDate: new Date(input.at).toISOString(),
  };
  db.ticketLogs.push(log);
  return log;
}

/** Các bước của một đơn theo thứ tự. */
export function stepsOfTicket(db: TenantDb, ticketId: number): MockTicketStep[] {
  return db.ticketSteps.filter((step) => step.ticketId === ticketId).sort((a, b) => a.stepNo - b.stepNo);
}

/** Đánh dấu đơn đã ghi: tăng số phiên bản dòng, cập nhật mốc sửa. */
export function touch(ticket: MockTicket, at: number): void {
  ticket.version += 1;
  ticket.updatedAt = new Date(at).toISOString();
}

/**
 * Kích hoạt một bước: phân công qua bốn giai đoạn, đặt hạn, trỏ đơn vào bước. Bước giao được cho một người → đang xử lý;
 * hàng đợi chung hoặc giao tay → vẫn chờ, chưa ai giữ.
 * @param actorUserId người làm đơn chuyển sang bước này (người gửi, người vừa duyệt) — ghi vào dòng tự giao việc.
 */
export function activateStep(db: TenantDb, ticket: MockTicket, step: MockTicketStep, actorUserId: number, at: number): StepActivation {
  const definition = db.workflowSteps.find((candidate) => candidate.id === step.workflowStepId);
  const iso = new Date(at).toISOString();
  let configWarning = false;
  if (definition) {
    const result = assignStep(db, ticket, definition, vietnamDateOf(at));
    step.assigneeUserId = result.assigneeUserId;
    step.delegatedFromUserId = result.delegatedFromUserId;
    step.assignedByRule = result.assignedByRule;
    configWarning = result.configWarning;
    step.dueDate = definition.slaHours === null ? null : new Date(at + definition.slaHours * HOUR_MS).toISOString();
  }
  if (step.assigneeUserId !== null) {
    step.status = 'IN_PROGRESS';
    step.startedAt = iso;
    logAction(db, ticket, { action: 'AUTO_ASSIGN', actorUserId, stepId: step.id, at });
  }
  ticket.currentStepId = step.id;
  ticket.dueDate = step.dueDate;
  return { step, configWarning, stepLimitExceeded: false };
}

/** Giao bước đầu cho quản trị doanh nghiệp khi đơn có quá nhiều bước — không chạy tiếp âm thầm. */
function holdForAdmin(ticket: MockTicket, step: MockTicketStep, adminId: number | null, at: number): StepActivation {
  step.assigneeUserId = adminId;
  step.status = adminId === null ? 'WAITING' : 'IN_PROGRESS';
  step.startedAt = adminId === null ? null : new Date(at).toISOString();
  ticket.currentStepId = step.id;
  ticket.dueDate = null;
  return { step, configWarning: true, stepLimitExceeded: true };
}

/**
 * Gửi một đơn nháp hoặc đơn đã thu hồi: cấp mã (đơn thu hồi giữ mã cũ), sinh toàn bộ bước theo điều kiện, giao bước đầu,
 * ghi nhật ký gửi. Đơn có quá 7 bước thì bước đầu giao quản trị doanh nghiệp kèm cảnh báo cấu hình.
 * @param adminId quản trị doanh nghiệp nhận đơn khi quá số bước.
 */
export function submitTicket(db: TenantDb, ticket: MockTicket, formCode: string, workflowId: number, adminId: number | null, at: number): SubmitOutcome {
  if (ticket.ticketCode === null) {
    const monthKey = vietnamDateOf(at).slice(0, 7).replace('-', '');
    const code = nextTicketCode(db, formCode, monthKey);
    if (code === null) return { ok: false, reason: 'CODE_EXHAUSTED' };
    ticket.ticketCode = code;
  }
  const iso = new Date(at).toISOString();
  const isResend = ticket.status === 'RECALLED';
  ticket.workflowId = workflowId;
  ticket.status = 'PENDING';
  ticket.submittedAt = isResend && ticket.submittedAt ? ticket.submittedAt : iso;
  ticket.completedAt = null;
  logAction(db, ticket, { action: 'SUBMIT', actorUserId: ticket.creatorUserId, at });

  const steps = createTicketSteps(db, ticket, planSteps(db, workflowId, ticket.formId, ticket.values));
  touch(ticket, at);
  const first = steps[0];
  if (!first) return { ok: true, activation: null };
  if (steps.length > MAX_TICKET_STEPS) return { ok: true, activation: holdForAdmin(ticket, first, adminId, at) };
  return { ok: true, activation: activateStep(db, ticket, first, ticket.creatorUserId, at) };
}

/** Đóng mọi đề nghị đang chờ của đơn khi đơn kết thúc bằng đường khác — người đề nghị không phải chờ vô hạn. */
function closePendingRequests(db: TenantDb, ticket: MockTicket, at: number): void {
  const iso = new Date(at).toISOString();
  const stepIds = new Set(stepsOfTicket(db, ticket.id).map((step) => step.id));
  for (const request of db.ticketCancelRequests) {
    if (request.ticketId === ticket.id && request.status === 'PENDING') {
      request.status = 'CANCELLED';
      request.decidedAt = iso;
    }
  }
  for (const request of db.ticketTransferRequests) {
    if (stepIds.has(request.ticketStepId) && request.status === 'PENDING') {
      request.status = 'CANCELLED';
      request.decidedAt = iso;
    }
  }
}

/** Kết thúc đơn với trạng thái cuối, bỏ qua mọi bước chưa xử lý. */
function finishTicket(db: TenantDb, ticket: MockTicket, status: 'APPROVED' | 'REJECTED' | 'CANCELLED', at: number): void {
  for (const step of stepsOfTicket(db, ticket.id)) {
    if (step.status === 'WAITING' || step.status === 'IN_PROGRESS') step.status = 'SKIPPED';
  }
  ticket.status = status;
  ticket.completedAt = new Date(at).toISOString();
  ticket.currentStepId = null;
  ticket.dueDate = null;
  closePendingRequests(db, ticket, at);
  touch(ticket, at);
}

/** Bước đang xử lý của đơn; `undefined` khi đơn không ở bước nào. */
export function currentStepOf(db: TenantDb, ticket: MockTicket): MockTicketStep | undefined {
  return db.ticketSteps.find((step) => step.id === ticket.currentStepId);
}

/**
 * Duyệt hoặc hoàn tất bước hiện tại: bước xong, kích hoạt bước chưa xử lý kế tiếp; không còn bước nào → đơn được duyệt.
 * Không có cờ "bước cuối" — hết bước chưa xử lý là điều kiện kết thúc duy nhất.
 * @returns bước vừa kích hoạt; `null` khi đơn đã duyệt xong.
 */
export function completeCurrentStep(db: TenantDb, ticket: MockTicket, actorUserId: number, comment: string | null, at: number): StepActivation | null {
  const current = currentStepOf(db, ticket);
  if (!current) return null;
  current.status = 'DONE';
  current.completedAt = new Date(at).toISOString();
  logAction(db, ticket, { action: 'APPROVE', actorUserId, stepId: current.id, onBehalfOfUserId: current.delegatedFromUserId, comment, at });
  const next = stepsOfTicket(db, ticket.id).find((step) => step.status === 'WAITING');
  if (!next) {
    finishTicket(db, ticket, 'APPROVED', at);
    return null;
  }
  const activation = activateStep(db, ticket, next, actorUserId, at);
  touch(ticket, at);
  return activation;
}

/** Từ chối đơn ở bước hiện tại — đơn kết thúc ngay, các bước còn lại bỏ qua. */
export function rejectTicket(db: TenantDb, ticket: MockTicket, actorUserId: number, reason: string, at: number): void {
  const current = currentStepOf(db, ticket);
  if (current) {
    current.status = 'DONE';
    current.completedAt = new Date(at).toISOString();
  }
  logAction(db, ticket, { action: 'REJECT', actorUserId, stepId: current?.id ?? null, onBehalfOfUserId: current?.delegatedFromUserId ?? null, comment: reason, at });
  finishTicket(db, ticket, 'REJECTED', at);
}

/** Yêu cầu hiệu chỉnh: đơn chờ người gửi sửa, bước hiện tại giữ nguyên không đóng. */
export function requestRevision(db: TenantDb, ticket: MockTicket, actorUserId: number, reason: string, at: number): void {
  const current = currentStepOf(db, ticket);
  logAction(db, ticket, { action: 'REQUEST_REVISION', actorUserId, stepId: current?.id ?? null, onBehalfOfUserId: current?.delegatedFromUserId ?? null, comment: reason, at });
  ticket.status = 'REVISION_REQUESTED';
  ticket.revisionCount += 1;
  touch(ticket, at);
}

/**
 * Gửi lại sau hiệu chỉnh với dữ liệu mới: giữ giá trị cũ để đánh dấu ô đã đổi, tăng vòng nộp, đơn quay về đúng bước đã yêu
 * cầu hiệu chỉnh. Phần tính lại các bước chưa xử lý theo dữ liệu mới làm cùng trang hiệu chỉnh.
 */
export function resubmitTicket(db: TenantDb, ticket: MockTicket, values: Record<string, MockTicketValue>, at: number): void {
  ticket.previousValues = ticket.values;
  ticket.values = values;
  ticket.submissionRound += 1;
  ticket.status = 'PENDING';
  logAction(db, ticket, { action: 'RESUBMIT', actorUserId: ticket.creatorUserId, stepId: ticket.currentStepId, at });
  touch(ticket, at);
}

/** Huỷ đơn (người đang giữ chấp thuận đề nghị huỷ) — các bước còn lại bỏ qua. */
export function cancelTicket(db: TenantDb, ticket: MockTicket, actorUserId: number, comment: string | null, at: number): void {
  logAction(db, ticket, { action: 'CANCEL', actorUserId, stepId: ticket.currentStepId, comment, at });
  finishTicket(db, ticket, 'CANCELLED', at);
}

/** `true` khi đơn đã có bước được xử lý (duyệt, từ chối, yêu cầu hiệu chỉnh) — từ đó không thu hồi được nữa. */
export function hasProcessedStep(db: TenantDb, ticket: MockTicket): boolean {
  const decisive: ApprovalAction[] = ['APPROVE', 'REJECT', 'REQUEST_REVISION'];
  return db.ticketLogs.some((log) => log.ticketId === ticket.id && decisive.includes(log.action));
}

/**
 * Thu hồi đơn chưa ai xử lý: xoá các bước chưa xử lý (xoá trước đề nghị chuyển việc gắn với chúng), đơn về trạng thái đã thu
 * hồi nhưng giữ mã đơn; người gửi sửa và gửi lại được.
 */
export function recallTicket(db: TenantDb, ticket: MockTicket, reason: string | null, at: number): void {
  const removedIds = new Set(stepsOfTicket(db, ticket.id).filter((step) => step.status === 'WAITING' || step.status === 'IN_PROGRESS').map((step) => step.id));
  db.ticketTransferRequests = db.ticketTransferRequests.filter((request) => !removedIds.has(request.ticketStepId));
  db.ticketSteps = db.ticketSteps.filter((step) => !removedIds.has(step.id));
  logAction(db, ticket, { action: 'RECALL', actorUserId: ticket.creatorUserId, comment: reason, at });
  ticket.status = 'RECALLED';
  ticket.currentStepId = null;
  ticket.dueDate = null;
  touch(ticket, at);
}
