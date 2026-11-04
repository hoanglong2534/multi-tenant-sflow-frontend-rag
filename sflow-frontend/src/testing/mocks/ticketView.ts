/**
 * Phần dùng chung của các bộ mock đơn từ: đọc phiên và kiểm quyền, tìm đơn trong phạm vi xem (ngoài phạm vi trả "không tìm
 * thấy" như đơn không tồn tại), dựng dòng danh sách và chi tiết đơn kèm danh sách thao tác được phép, kiểm người giữ bước và
 * số phiên bản dòng, báo người nhận khi bước được giao. ticketMockApi.ts và ticketProcessMockApi.ts dùng các hàm này.
 */
import type { PermissionCode } from '@/config/permissions';
import type { TicketAttachment, TicketCreator, TicketDetail, TicketPerson, TicketRow, TicketStepView } from '@/features/ticket/types/ticket';
import type { EndpointCode } from '@/lib/api/envelope';
import type { ApprovalAction, TicketAction, TicketStatus } from '@/types/enums';

import { getDb } from './db';
import { toFieldDefinition } from './engine/conditionFields';
import { fieldsOf } from './engine/formVersions';
import { currentStepOf, hasProcessedStep, stepsOfTicket, type StepActivation } from './engine/ticketFlow';
import { canRelease, canReassign, isInQueue, stepCandidates, transferDeciderOf } from './engine/ticketPeople';
import { canViewTicket, overdueOf } from './engine/ticketScope';
import { requirePermission } from './guard';
import { resolveAvatarUrl } from './imageStore';
import { sendMail } from './mail';
import type { MockFormTemplate, MockTenant, MockTicket, MockTicketStep, MockUser, TenantDb } from './model';
import { displayDate, fail, vietnamDateOf } from './mockServer';
import { pushNotification } from './notify';
import { permissionsOf } from './rbac';
import { tenantSession } from './tenantContext';

/** Tên trạng thái đơn trong câu báo "đang ở trạng thái …". */
export const STATUS_LABELS: Record<TicketStatus, string> = {
  DRAFT: 'Nháp',
  PENDING: 'Chờ xử lý',
  REVISION_REQUESTED: 'Chờ hiệu chỉnh',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã huỷ',
  RECALLED: 'Đã thu hồi',
};
/** Trạng thái đơn còn sửa được giá trị và tệp. */
export const EDITABLE_STATUSES: TicketStatus[] = ['DRAFT', 'REVISION_REQUESTED', 'RECALLED'];
/** Số ký tự đầu của lý do đưa vào thông báo. */
export const NOTI_EXCERPT_LENGTH = 100;
// ─── Phiên, tra cứu ───

/** Đọc phiên của lời gọi và kiểm quyền (khi có liệt kê quyền). */
export function session(endpoint: EndpointCode, ...anyOf: PermissionCode[]) {
  const context = tenantSession(endpoint);
  if (anyOf.length > 0) requirePermission(endpoint, context.db, context.user, ...anyOf);
  return context;
}

/** Tìm đơn người gọi được xem; không có hoặc ngoài phạm vi → 404 như nhau, không để lộ đơn nào tồn tại. */
export function findVisibleTicket(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): MockTicket {
  const ticket = db.tickets.find((candidate) => candidate.id === id);
  if (!ticket || !canSeeTicket(db, user, ticket)) fail(endpoint, 404, 'MSG-32');
  return ticket;
}

/**
 * `true` khi người này mở được đơn: phạm vi xem thường, cộng người phải thao tác trên bước hiện tại dù chưa từng xử lý đơn —
 * ứng viên hàng đợi chung, trưởng đơn vị ghi đè hoặc giao tay được, trưởng đơn vị đang phải quyết đề nghị chuyển việc.
 */
export function canSeeTicket(db: TenantDb, user: MockUser, ticket: MockTicket): boolean {
  if (canViewTicket(db, user, ticket)) return true;
  const current = currentStepOf(db, ticket);
  if (ticket.status !== 'PENDING' || !current) return false;
  if (canReassign(db, user, ticket, current) || isQueueCandidate(db, user, ticket, current)) return true;
  return db.ticketTransferRequests.some((request) => {
    if (request.ticketStepId !== current.id || request.status !== 'PENDING') return false;
    const requester = db.users.find((candidate) => candidate.id === request.requesterUserId);
    return requester !== undefined && transferDeciderOf(db, requester)?.id === user.id;
  });
}

/** Tìm đơn của chính người gọi; xem được mà không phải người gửi → 403. */
export function findOwnTicket(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): MockTicket {
  const ticket = findVisibleTicket(endpoint, db, user, id);
  if (ticket.creatorUserId !== user.id) fail(endpoint, 403, 'MSG-30');
  return ticket;
}

/** Phiên bản mẫu đơn của đơn. */
export function formOf(db: TenantDb, ticket: MockTicket): MockFormTemplate {
  const form = db.formTemplates.find((candidate) => candidate.id === ticket.formId);
  if (!form) throw new Error(`Dữ liệu mock hỏng: đơn ${ticket.id} trỏ tới mẫu đơn ${ticket.formId} không tồn tại`);
  return form;
}

/** Tên hiển thị của đơn trong câu báo: mã đơn, hoặc tên mẫu đơn khi còn nháp. */
function ticketLabel(db: TenantDb, ticket: MockTicket): string {
  return ticket.ticketCode ?? formOf(db, ticket).formName;
}

/** Đơn không ở trạng thái cần → 409 "đang ở trạng thái …". */
export function failWrongStatus(endpoint: EndpointCode, db: TenantDb, ticket: MockTicket): never {
  fail(endpoint, 409, 'MSG-34', { params: { doiTuong: 'Đơn', ten: ticketLabel(db, ticket), trangThai: STATUS_LABELS[ticket.status] } });
}

/** Người trên đơn kèm ảnh đại diện; `null` khi không có. */
export function personOf(db: TenantDb, tenantCode: string, userId: number | null): TicketPerson | null {
  const user = db.users.find((candidate) => candidate.id === userId);
  if (!user) return null;
  return { id: user.id, fullName: user.fullName, avatarUrl: resolveAvatarUrl(tenantCode, user.id, user.avatarUrl) };
}

/** Người gửi kèm tên đơn vị, chức danh. */
export function creatorOf(db: TenantDb, tenantCode: string, userId: number): TicketCreator {
  const user = db.users.find((candidate) => candidate.id === userId);
  return {
    ...requiredPerson(db, tenantCode, userId),
    departmentName: db.departments.find((department) => department.id === user?.departmentId)?.name ?? null,
    positionName: db.positions.find((position) => position.id === user?.positionId)?.name ?? null,
  };
}

/** Như `personOf` nhưng luôn trả một người — dùng cho người gửi (luôn tồn tại vì không xoá cứng người dùng). */
export function requiredPerson(db: TenantDb, tenantCode: string, userId: number): TicketPerson {
  return personOf(db, tenantCode, userId) ?? { id: userId, fullName: '', avatarUrl: null };
}

// ─── Dựng dữ liệu trả về ───

/** Một dòng của danh sách đơn lúc `now`. */
export function toRow(db: TenantDb, tenantCode: string, ticket: MockTicket, now: number): TicketRow {
  const form = formOf(db, ticket);
  const steps = stepsOfTicket(db, ticket.id);
  const current = currentStepOf(db, ticket);
  const lastRevision = [...db.ticketLogs].reverse().find((log) => log.ticketId === ticket.id && log.action === 'REQUEST_REVISION');
  return {
    id: ticket.id,
    ticketCode: ticket.ticketCode,
    form: { id: form.id, formName: form.formName, version: form.version },
    creator: requiredPerson(db, tenantCode, ticket.creatorUserId),
    submittedAt: ticket.submittedAt,
    updatedAt: ticket.updatedAt,
    completedAt: ticket.completedAt,
    status: ticket.status,
    currentStep: current ? { stepNo: current.stepNo, stepCount: steps.length, stepName: current.stepName, assignedByRule: current.assignedByRule } : null,
    assignee: current ? personOf(db, tenantCode, current.assigneeUserId) : null,
    dueDate: ticket.dueDate,
    overdue: overdueOf(db, ticket, now),
    priority: ticket.priority,
    revisionsLeft: Math.max(0, 3 - ticket.revisionCount),
    lastRevisionComment: ticket.status === 'REVISION_REQUESTED' ? (lastRevision?.comment ?? null) : null,
  };
}

/** Thao tác người gửi làm được: thu hồi hoặc đề nghị huỷ đơn đang chờ, sửa và gửi lại, thêm tệp khi đơn còn sửa được. */
function creatorActionsOf(db: TenantDb, ticket: MockTicket, permissions: PermissionCode[]): TicketAction[] {
  const actions: TicketAction[] = [];
  if (ticket.status === 'PENDING') {
    const processed = hasProcessedStep(db, ticket);
    const hasPendingCancel = db.ticketCancelRequests.some((request) => request.ticketId === ticket.id && request.status === 'PENDING');
    if (!processed && permissions.includes('TICKET_CREATE')) actions.push('RECALL');
    if (processed && !hasPendingCancel && permissions.includes('TICKET_CANCEL')) actions.push('CANCEL_REQUEST');
  }
  if (ticket.status === 'REVISION_REQUESTED') actions.push('RESUBMIT');
  if (EDITABLE_STATUSES.includes(ticket.status)) actions.push('ADD_ATTACHMENT');
  return actions;
}

/**
 * Thao tác người giữ bước làm được: duyệt / hoàn tất theo quyền của loại bước, từ chối và yêu cầu hiệu chỉnh khi có quyền
 * duyệt, chuyển tiếp, xin chuyển việc (khi bước chưa có đề nghị đang chờ), trả việc về hàng đợi khi vừa nhận mà chưa xử lý.
 */
function holderActionsOf(db: TenantDb, step: MockTicketStep, permissions: PermissionCode[]): TicketAction[] {
  const actions: TicketAction[] = [];
  const decidePermission: PermissionCode = step.stepType === 'APPROVAL' ? 'TICKET_APPROVE' : 'TICKET_PROCESS';
  if (permissions.includes(decidePermission)) actions.push('APPROVE');
  if (permissions.includes('TICKET_APPROVE')) actions.push('REJECT', 'REQUEST_REVISION');
  if (permissions.includes('TICKET_FORWARD')) actions.push('FORWARD');
  const hasPendingTransfer = db.ticketTransferRequests.some((request) => request.ticketStepId === step.id && request.status === 'PENDING');
  if (!hasPendingTransfer) actions.push('TRANSFER_REQUEST');
  if (permissions.includes('TICKET_PROCESS') && canRelease(db, step)) actions.push('RELEASE');
  return actions;
}

/** `true` khi người này nằm trong nhóm ứng viên của bước hàng đợi chung đang chờ người nhận. */
function isQueueCandidate(db: TenantDb, user: MockUser, ticket: MockTicket, step: MockTicketStep): boolean {
  return isInQueue(step) && stepCandidates(db, ticket, step).some((candidate) => candidate.id === user.id);
}

/** Thao tác người xem làm được ngay lúc này trên đơn — giao diện chỉ hiện nút có trong danh sách. */
function allowedActionsOf(db: TenantDb, user: MockUser, ticket: MockTicket): TicketAction[] {
  const permissions = permissionsOf(db, user);
  const actions = ticket.creatorUserId === user.id ? creatorActionsOf(db, ticket, permissions) : [];
  const current = currentStepOf(db, ticket);
  if (ticket.status !== 'PENDING' || !current) return actions;
  if (current.status === 'IN_PROGRESS' && current.assigneeUserId === user.id) actions.push(...holderActionsOf(db, current, permissions));
  if (canReassign(db, user, ticket, current)) actions.push('REASSIGN');
  if (permissions.includes('TICKET_PROCESS') && isQueueCandidate(db, user, ticket, current)) actions.push('CLAIM');
  return actions;
}

/** Một bước của đơn trên chi tiết đơn. */
function toStepView(db: TenantDb, tenantCode: string, stepId: number): TicketStepView | null {
  const step = db.ticketSteps.find((candidate) => candidate.id === stepId);
  if (!step) return null;
  return {
    id: step.id,
    stepNo: step.stepNo,
    stepName: step.stepName,
    stepType: step.stepType,
    status: step.status,
    assignee: personOf(db, tenantCode, step.assigneeUserId),
    delegatedFrom: personOf(db, tenantCode, step.delegatedFromUserId),
    assignedByRule: step.assignedByRule,
    createdFrom: step.createdFrom,
    startedAt: step.startedAt,
    completedAt: step.completedAt,
    dueDate: step.dueDate,
  };
}

/** Thông tin một tệp đính kèm. */
export function toAttachment(db: TenantDb, tenantCode: string, attachmentId: number): TicketAttachment | null {
  const attachment = db.ticketAttachments.find((candidate) => candidate.id === attachmentId);
  if (!attachment) return null;
  const field = db.formFields.find((candidate) => candidate.id === attachment.fieldId);
  return {
    id: attachment.id,
    fileName: attachment.fileName,
    fileSize: attachment.fileSize,
    fieldKey: field?.fieldKey ?? null,
    uploadedBy: personOf(db, tenantCode, attachment.uploadedBy),
    uploadedAt: attachment.uploadedAt,
  };
}

/** Chi tiết một đơn cho người xem. */
export function toDetail(db: TenantDb, tenantCode: string, user: MockUser, ticket: MockTicket): TicketDetail {
  const form = formOf(db, ticket);
  const creator = db.users.find((candidate) => candidate.id === ticket.creatorUserId);
  const pendingCancel = db.ticketCancelRequests.find((request) => request.ticketId === ticket.id && request.status === 'PENDING');
  const steps = stepsOfTicket(db, ticket.id)
    .map((step) => toStepView(db, tenantCode, step.id))
    .filter((step): step is TicketStepView => step !== null);
  const attachments = db.ticketAttachments
    .filter((attachment) => attachment.ticketId === ticket.id)
    .map((attachment) => toAttachment(db, tenantCode, attachment.id))
    .filter((attachment): attachment is TicketAttachment => attachment !== null);
  const pendingTransfer = db.ticketTransferRequests.some((request) => request.ticketStepId === ticket.currentStepId && request.status === 'PENDING');
  return {
    id: ticket.id,
    ticketCode: ticket.ticketCode,
    status: ticket.status,
    priority: ticket.priority,
    version: ticket.version,
    revisionCount: ticket.revisionCount,
    submissionRound: ticket.submissionRound,
    form: { id: form.id, formCode: form.formCode, formName: form.formName, version: form.version, archiveReason: form.archiveReason },
    creator: creatorOf(db, tenantCode, ticket.creatorUserId),
    createdAt: ticket.createdAt,
    submittedAt: ticket.submittedAt,
    completedAt: ticket.completedAt,
    fields: fieldsOf(db, form.id).map(toFieldDefinition),
    values: ticket.values,
    previousValues: ticket.previousValues,
    steps,
    currentStepId: ticket.currentStepId,
    attachments,
    pendingRequests: {
      cancelRequest: pendingCancel ? { requesterName: creator?.fullName ?? '', createdAt: pendingCancel.createdAt } : null,
      transferRequest: pendingTransfer,
    },
    allowedActions: allowedActionsOf(db, user, ticket),
  };
}

/** Báo người nhận bước vừa giao: thông báo được giao xử lý (kèm thư), hoặc cảnh báo cấu hình cho quản trị doanh nghiệp. */
export function announceActivation(db: TenantDb, tenant: MockTenant, ticket: MockTicket, activation: StepActivation | null): void {
  if (!activation || activation.step.assigneeUserId === null) return;
  const form = formOf(db, ticket);
  const workflow = db.workflows.find((candidate) => candidate.id === ticket.workflowId);
  const creator = db.users.find((candidate) => candidate.id === ticket.creatorUserId);
  const assignee = db.users.find((candidate) => candidate.id === activation.step.assigneeUserId);
  const link = `/tickets/${ticket.id}`;
  const code = ticket.ticketCode ?? '';
  if (activation.configWarning) {
    pushNotification(db, {
      userId: activation.step.assigneeUserId,
      type: 'CONFIG_WARNING',
      params: { maDon: code, tenBuoc: activation.step.stepName, tenQuyTrinh: workflow?.workflowName ?? '' },
      contentKey: activation.stepLimitExceeded ? 'contentStepLimit' : undefined,
      link,
    });
    return;
  }
  const dueText = activation.step.dueDate ? displayDate(vietnamDateOf(Date.parse(activation.step.dueDate))) : 'không đặt hạn';
  pushNotification(db, {
    userId: activation.step.assigneeUserId,
    type: 'TICKET_ASSIGNED',
    params: {
      maDon: code,
      tenMauDon: form.formName,
      hoTenNguoiGui: creator?.fullName ?? '',
      k: activation.step.stepNo,
      n: stepsOfTicket(db, ticket.id).length,
      tenBuoc: activation.step.stepName,
      thoiDiem: dueText,
    },
    link,
  });
  // Thư gửi sau khi ghi xong; thư lỗi không làm hỏng việc gửi đơn
  if (assignee) sendMail(getDb().master, { template: 'MAIL-03', to: assignee.email, subject: `[${tenant.name}] Đơn ${code} chờ bạn xử lý` });
}

// ─── Kiểm người giữ bước, số phiên bản dòng ───

/** Động từ của hành động trong câu báo "bước này vừa được … {hành động} lúc …". */
const ACTION_VERBS: Partial<Record<ApprovalAction, string>> = {
  APPROVE: 'duyệt',
  REJECT: 'từ chối',
  REQUEST_REVISION: 'yêu cầu hiệu chỉnh',
  FORWARD: 'chuyển tiếp',
  REASSIGN: 'giao lại',
  CLAIM: 'nhận',
  RELEASE: 'trả về hàng đợi',
  RECALL: 'thu hồi',
  CANCEL: 'huỷ',
  RESUBMIT: 'gửi lại',
};

/** Giờ và ngày theo giờ Việt Nam, dạng `HH:mm dd/MM/yyyy`, cho câu báo. */
export function displayDateTime(iso: string): string {
  const ms = Date.parse(iso);
  const time = new Date(ms + 7 * 3_600_000).toISOString().slice(11, 16);
  return `${time} ${displayDate(vietnamDateOf(ms))}`;
}

/** Báo 409 "người khác đã quyết trước" kèm ai, làm gì, lúc nào — lấy từ dòng nhật ký gần nhất của đơn. */
export function failDecidedByOther(endpoint: EndpointCode, db: TenantDb, ticket: MockTicket): never {
  const last = [...db.ticketLogs].reverse().find((log) => log.ticketId === ticket.id && ACTION_VERBS[log.action] !== undefined);
  const actor = db.users.find((user) => user.id === last?.actorUserId);
  fail(endpoint, 409, 'MSG-96', {
    params: { hoTen: actor?.fullName ?? '', hanhDong: last ? (ACTION_VERBS[last.action] ?? '') : 'xử lý', thoiDiem: last ? displayDateTime(last.actionDate) : '' },
  });
}

/**
 * Kiểm người gọi đang giữ bước hiện tại của đơn đang chờ và gửi đúng số phiên bản dòng. Đơn đã đổi (người khác vừa quyết,
 * số phiên bản lệch) → 409 kèm ai đã làm gì; người khác gọi thẳng → 403.
 * @returns bước hiện tại.
 */
export function requireHolder(endpoint: EndpointCode, db: TenantDb, user: MockUser, ticket: MockTicket, version: number): MockTicketStep {
  const current = currentStepOf(db, ticket);
  if (ticket.status !== 'PENDING' || !current || version !== ticket.version) failDecidedByOther(endpoint, db, ticket);
  if (current.status !== 'IN_PROGRESS' || current.assigneeUserId !== user.id) fail(endpoint, 403, 'MSG-30');
  return current;
}

/** Lý do đã cắt khoảng trắng, độ dài trong khoảng; sai → 400 trỏ đúng ô. Tuỳ chọn mà bỏ trống → `null`. */
export function cleanText(endpoint: EndpointCode, raw: string | null | undefined, min: number, max: number, key = 'reason'): string | null {
  const text = raw?.trim() ?? '';
  if (text.length === 0 && min === 0) return null;
  if (text.length < min || text.length > max) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key, message: '' }] });
  return text;
}

/** Như `cleanText` nhưng lý do bắt buộc — luôn trả chuỗi. */
export function requiredText(endpoint: EndpointCode, raw: string | null | undefined, min: number, max: number, key = 'reason'): string {
  return cleanText(endpoint, raw, min, max, key) ?? '';
}

/** Mã đơn để điền vào thông báo. */
export function codeOf(ticket: MockTicket): string {
  return ticket.ticketCode ?? '';
}

/** Đoạn đầu của lý do đưa vào thông báo. */
export function excerpt(text: string | null): string {
  return (text ?? '').slice(0, NOTI_EXCERPT_LENGTH);
}

/** Đường dẫn chi tiết đơn tính từ gốc cây tenant — liên kết của thông báo. */
export function ticketLink(ticket: MockTicket): string {
  return `/tickets/${ticket.id}`;
}

/** Gửi thư cho một người trong doanh nghiệp (giả lập); thư lỗi không làm hỏng thao tác. */
export function mailTo(tenant: MockTenant, user: MockUser | undefined, template: string, subject: string): void {
  if (user) sendMail(getDb().master, { template, to: user.email, subject: `[${tenant.name}] ${subject}` });
}

/** Người dùng theo khoá; không có → `undefined`. */
export function userById(db: TenantDb, userId: number | null | undefined): MockUser | undefined {
  return db.users.find((user) => user.id === userId);
}
