/**
 * Các bước chuyển trạng thái của đơn trong "máy chủ mock": gửi (mã đơn, sinh bước, giao bước đầu), kích hoạt bước kế,
 * duyệt xong một bước, từ chối, yêu cầu hiệu chỉnh, gửi lại (tính lại các bước chưa xử lý), huỷ, thu hồi. Chỉ ghi dữ liệu
 * đơn — không phát thông báo, không kiểm quyền: bộ điều hợp API (ticketMockApi.ts) kiểm rồi gọi các hàm này, dữ liệu mẫu
 * cũng dựng đơn bằng chính các hàm này. Chuyển tiếp, ghi đè, nhận việc nằm ở ticketProcessing.ts.
 */
import type { ApprovalAction } from '@/types/enums';

import type { MockTicket, MockTicketLog, MockTicketStep, MockTicketValue, TenantDb } from '../model';
import { vietnamDateOf } from '../mockServer';

import { assignStep, eligibleCandidates, processedUserIds } from './assignment';
import { nextTicketCode } from './ticketCodes';
import { createTicketSteps, MAX_TICKET_STEPS, planSteps, type PreviewStep } from './ticketSteps';

const HOUR_MS = 3_600_000;
/** Số lần yêu cầu hiệu chỉnh tối đa; lần kế tiếp đơn tự chuyển bị từ chối. */
export const MAX_REVISIONS = 3;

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
  input: {
    action: ApprovalAction;
    actorUserId: number;
    stepId?: number | null;
    onBehalfOfUserId?: number | null;
    targetUserId?: number | null;
    comment?: string | null;
    at: number;
  },
): MockTicketLog {
  db.seq.ticketLog += 1;
  const log: MockTicketLog = {
    id: db.seq.ticketLog,
    ticketId: ticket.id,
    ticketStepId: input.stepId ?? null,
    submissionRound: ticket.submissionRound,
    actorUserId: input.actorUserId,
    onBehalfOfUserId: input.onBehalfOfUserId ?? null,
    targetUserId: input.targetUserId ?? null,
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
    step.heldForAdmin = result.configWarning;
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

/** Giao một bước cho quản trị doanh nghiệp khi đơn có quá nhiều bước — không chạy tiếp âm thầm. */
export function holdForAdmin(ticket: MockTicket, step: MockTicketStep, adminId: number | null, at: number): StepActivation {
  step.assigneeUserId = adminId;
  step.heldForAdmin = true;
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

/** Đóng đề nghị chuyển việc đang chờ của một bước khi bước đã xong bằng đường khác. */
export function closeStepTransferRequests(db: TenantDb, stepId: number, at: number): void {
  for (const request of db.ticketTransferRequests) {
    if (request.ticketStepId === stepId && request.status === 'PENDING') {
      request.status = 'CANCELLED';
      request.decidedAt = new Date(at).toISOString();
    }
  }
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
  closeStepTransferRequests(db, current.id, at);
  return activateNextStep(db, ticket, actorUserId, at);
}

/** Kích hoạt bước chưa xử lý kế tiếp; không còn bước nào → đơn được duyệt. @returns bước vừa kích hoạt; `null` khi đơn xong. */
function activateNextStep(db: TenantDb, ticket: MockTicket, actorUserId: number, at: number): StepActivation | null {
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

/** Câu lý do khi đơn tự chuyển bị từ chối vì bị yêu cầu hiệu chỉnh quá số lần cho phép. */
const OVER_REVISION_REASON = `Vượt số lần hiệu chỉnh cho phép (${MAX_REVISIONS} lần).`;

/**
 * Yêu cầu hiệu chỉnh: đơn chờ người gửi sửa, bước hiện tại giữ nguyên không đóng. Đơn đã bị yêu cầu đủ 3 lần thì lần này
 * không trả lỗi mà đơn tự chuyển bị từ chối, lý do vượt số lần hiệu chỉnh.
 * @returns `'REJECTED'` khi đơn bị từ chối vì quá số lần; `'REVISION'` khi đơn về người gửi sửa.
 */
export function requestRevision(db: TenantDb, ticket: MockTicket, actorUserId: number, reason: string, at: number): 'REVISION' | 'REJECTED' {
  if (ticket.revisionCount >= MAX_REVISIONS) {
    rejectTicket(db, ticket, actorUserId, `${OVER_REVISION_REASON} ${reason}`, at);
    return 'REJECTED';
  }
  const current = currentStepOf(db, ticket);
  logAction(db, ticket, { action: 'REQUEST_REVISION', actorUserId, stepId: current?.id ?? null, onBehalfOfUserId: current?.delegatedFromUserId ?? null, comment: reason, at });
  ticket.status = 'REVISION_REQUESTED';
  ticket.revisionCount += 1;
  touch(ticket, at);
  return 'REVISION';
}

/** Kết quả tính lại các bước khi gửi lại sau hiệu chỉnh. */
export interface RecomputeResult {
  /** Bước quy trình được bổ sung vì dữ liệu mới thoả thêm điều kiện. */
  added: MockTicketStep[];
  /** Tên các bước chưa xử lý bị bỏ vì dữ liệu mới không còn thoả điều kiện. */
  removedNames: string[];
  /** `true` khi chính bước đang chờ hiệu chỉnh không còn áp dụng nên bị bỏ qua. */
  currentSkipped: boolean;
}

/** Thứ tự (trong quy trình) của bước sinh theo quy trình gần nhất ở hoặc trước bước hiện tại — mốc để sinh lại các bước sau. */
function anchorStepOrder(db: TenantDb, steps: MockTicketStep[], current: MockTicketStep): number {
  const anchor = [...steps].reverse().find((step) => step.createdFrom === 'RULE' && step.stepNo <= current.stepNo);
  const definition = db.workflowSteps.find((candidate) => candidate.id === anchor?.workflowStepId);
  return definition?.stepOrder ?? 0;
}

/**
 * Tính lại các bước chưa xử lý theo dữ liệu mới (không ghi nhật ký, không kích hoạt bước): giữ bước đã xong và bước đã
 * chuyển tiếp, xoá bước chờ tới lượt sinh từ quy trình (giữ bước do chuyển tiếp), sinh lại các bước quy trình sau mốc nếu
 * điều kiện thoả, đánh số lại liên tục. Bước hiện tại sinh từ quy trình mà không còn thoả điều kiện thì đánh dấu bỏ qua.
 */
export function recomputeSteps(db: TenantDb, ticket: MockTicket): RecomputeResult {
  const result: RecomputeResult = { added: [], removedNames: [], currentSkipped: false };
  const current = currentStepOf(db, ticket);
  if (!current || ticket.workflowId === null) return result;
  const steps = stepsOfTicket(db, ticket.id);
  const anchorOrder = anchorStepOrder(db, steps, current);
  const planned = planSteps(db, ticket.workflowId, ticket.formId, ticket.values);

  const removed = steps.filter((step) => step.status === 'WAITING' && step.createdFrom === 'RULE');
  const removedIds = new Set(removed.map((step) => step.id));
  db.ticketTransferRequests = db.ticketTransferRequests.filter((request) => !removedIds.has(request.ticketStepId));
  db.ticketSteps = db.ticketSteps.filter((step) => !removedIds.has(step.id));

  const currentPlan = planned.find((plan) => plan.definition.id === current.workflowStepId);
  if (current.createdFrom === 'RULE' && currentPlan && !currentPlan.applies) {
    current.status = 'SKIPPED';
    result.currentSkipped = true;
  }
  const toCreate = planned.filter((plan) => plan.applies && plan.definition.stepOrder > anchorOrder);
  const created = createTicketSteps(db, ticket, toCreate);
  const createdDefinitionIds = new Set(created.map((step) => step.workflowStepId));
  result.added = created.filter((step) => !removed.some((old) => old.workflowStepId === step.workflowStepId));
  result.removedNames = removed.filter((old) => !createdDefinitionIds.has(old.workflowStepId)).map((old) => old.stepName);

  // Đánh số lại: các bước cũ còn giữ theo thứ tự cũ, bước vừa sinh nối sau cùng
  const kept = stepsOfTicket(db, ticket.id).filter((step) => !created.includes(step));
  [...kept, ...created].forEach((step, index) => {
    step.stepNo = index + 1;
  });
  return result;
}

/** Một bước của đường đi xem trước lúc hiệu chỉnh — kèm thay đổi so với đường đi hiện tại. */
export interface RevisionPreviewStep extends PreviewStep {
  /** `ADDED` khi bước sẽ được thêm, `REMOVED` khi bước đang có sẽ bị bỏ; `null` khi không đổi. */
  change: 'ADDED' | 'REMOVED' | null;
}

/**
 * Xem trước đường đi khi đơn đang chờ hiệu chỉnh — không ghi gì: chỉ các bước quy trình chưa xử lý (bước đang chờ hiệu chỉnh
 * và các bước sau mốc), đánh dấu bước sẽ thêm hoặc bỏ so với các bước hiện có của đơn.
 * @param onDate ngày dự kiến gửi lại `yyyy-MM-dd`, để tra uỷ quyền.
 */
export function previewRevision(db: TenantDb, ticket: MockTicket, values: Record<string, MockTicketValue>, onDate: string): RevisionPreviewStep[] {
  const current = currentStepOf(db, ticket);
  const creator = db.users.find((user) => user.id === ticket.creatorUserId);
  if (!current || !creator || ticket.workflowId === null) return [];
  const steps = stepsOfTicket(db, ticket.id);
  const anchorOrder = anchorStepOrder(db, steps, current);
  const pending = steps.filter((step) => step.createdFrom === 'RULE' && (step.status === 'WAITING' || step.id === current.id));
  const pendingDefinitionIds = new Set(pending.map((step) => step.workflowStepId));
  const excluded = processedUserIds(db, ticket.id);
  return planSteps(db, ticket.workflowId, ticket.formId, values)
    .filter(({ definition }) => definition.stepOrder > anchorOrder || definition.id === current.workflowStepId)
    .map(({ definition, applies }) => {
      const exists = pendingDefinitionIds.has(definition.id);
      let change: RevisionPreviewStep['change'] = null;
      if (applies && !exists) change = 'ADDED';
      if (!applies && exists) change = 'REMOVED';
      let expectedAssignee: string | null = null;
      if (applies && definition.id !== current.workflowStepId) {
        const { candidates } = eligibleCandidates(db, definition, creator, excluded, onDate);
        expectedAssignee = candidates.length === 1 ? (candidates[0]?.fullName ?? null) : null;
      }
      return { stepOrder: definition.stepOrder, stepName: definition.stepName, applies, expectedAssignee, change };
    });
}

/** Số bước còn tính vào giới hạn 7 bước của một đơn — bước bị bỏ qua không tính. */
export function countedStepCount(db: TenantDb, ticketId: number): number {
  return stepsOfTicket(db, ticketId).filter((step) => step.status !== 'SKIPPED').length;
}

/**
 * Gửi lại sau hiệu chỉnh với dữ liệu mới: giữ giá trị cũ để đánh dấu ô đã đổi, tăng vòng nộp, tính lại các bước chưa xử lý.
 * Đơn quay về đúng bước đã yêu cầu hiệu chỉnh, không về bước 1. Bước đó không còn áp dụng thì chuyển sang bước kế; không
 * còn bước nào thì đơn được duyệt ngay. Quá 7 bước thì bước hiện tại giao quản trị doanh nghiệp kèm cảnh báo cấu hình.
 * @param adminId quản trị doanh nghiệp nhận bước khi đơn quá số bước.
 * @returns bước cần báo người xử lý (bước cũ hoặc bước kế; `null` khi đơn đã duyệt xong) và kết quả tính lại.
 */
export function resubmitTicket(
  db: TenantDb,
  ticket: MockTicket,
  values: Record<string, MockTicketValue>,
  adminId: number | null,
  at: number,
): { activation: StepActivation | null; recompute: RecomputeResult } {
  ticket.previousValues = ticket.values;
  ticket.values = values;
  ticket.submissionRound += 1;
  ticket.status = 'PENDING';
  logAction(db, ticket, { action: 'RESUBMIT', actorUserId: ticket.creatorUserId, stepId: ticket.currentStepId, at });
  const recompute = recomputeSteps(db, ticket);
  const current = currentStepOf(db, ticket);
  let activation: StepActivation | null;
  if (recompute.currentSkipped || !current) {
    activation = activateNextStep(db, ticket, ticket.creatorUserId, at);
  } else if (countedStepCount(db, ticket.id) > MAX_TICKET_STEPS) {
    activation = holdForAdmin(ticket, current, adminId, at);
  } else {
    activation = { step: current, configWarning: false, stepLimitExceeded: false };
  }
  touch(ticket, at);
  return { activation, recompute };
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
