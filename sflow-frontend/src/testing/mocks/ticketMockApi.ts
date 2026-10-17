/**
 * Bộ điều hợp MOCK của đơn từ — cùng hành vi máy chủ thật: danh mục mẫu đơn gửi được (chỉ bản đang dùng), lưu nháp không
 * kiểm đủ ràng buộc, gửi đơn kiểm đủ rồi cấp mã, sinh bước theo điều kiện, phân công bốn giai đoạn, đếm hạn mức đơn tháng ·
 * năm danh sách theo phạm vi xem · chi tiết ngoài phạm vi trả "không tìm thấy" như đơn không tồn tại · thu hồi, đề nghị
 * huỷ · tệp đính kèm kiểm đuôi, dung lượng, hạn mức dung lượng gói. Phần sinh bước, phân công nằm ở engine/.
 */
import type { PermissionCode } from '@/config/permissions';
import type { TicketApi } from '@/features/ticket/api/ticketApi';
import type {
  CatalogForm,
  CatalogGroup,
  ComposeForm,
  TicketAttachment,
  TicketCreator,
  TicketDetail,
  TicketListQuery,
  TicketPerson,
  TicketRow,
  TicketScope,
  TicketStepView,
  TicketValues,
  TimelineEntry,
} from '@/features/ticket/types/ticket';
import type { DownloadedFile } from '@/lib/api/download';
import type { EndpointCode } from '@/lib/api/envelope';
import { checkFieldValue, extensionOf } from '@/lib/forms/fieldRules';
import { FORM_CATEGORY_ICONS, PRIORITIES, type FieldType, type TicketAction, type TicketStatus } from '@/types/enums';
import type { FormFieldDefinition } from '@/types/form';

import { toCsvFile } from './csv';
import { getDb, saveDb } from './db';
import { toFieldDefinition } from './engine/conditionFields';
import { fieldsOf } from './engine/formVersions';
import { addStorageBytes, countSubmittedTicket, isTicketQuotaReached, storageOf, ticketQuotaOf } from './engine/ticketQuota';
import { currentStepOf, hasProcessedStep, logAction, recallTicket, stepsOfTicket, submitTicket, touch, type StepActivation } from './engine/ticketFlow';
import { canViewTicket, departmentWithChildren, involvedUserIds, isHolder, managedDepartmentTree, overdueOf } from './engine/ticketScope';
import { previewPath } from './engine/ticketSteps';
import { readFile, removeFile, storeFile } from './fileStore';
import { requirePermission } from './guard';
import { resolveAvatarUrl } from './imageStore';
import { sendMail } from './mail';
import type { MockFormTemplate, MockTenant, MockTicket, MockTicketValue, MockUser, TenantDb } from './model';
import { delay, displayDate, fail, today, vietnamDateOf } from './mockServer';
import { pushNotification } from './notify';
import { matchesQuery, paginate, sortRows } from './query';
import { activeAdminIds, permissionsOf } from './rbac';
import { tenantSession } from './tenantContext';

/** Tên trạng thái đơn trong câu báo "đang ở trạng thái …". */
const STATUS_LABELS: Record<TicketStatus, string> = {
  DRAFT: 'Nháp',
  PENDING: 'Chờ xử lý',
  REVISION_REQUESTED: 'Chờ hiệu chỉnh',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã huỷ',
  RECALLED: 'Đã thu hồi',
};
/** Trạng thái đơn còn sửa được giá trị và tệp. */
const EDITABLE_STATUSES: TicketStatus[] = ['DRAFT', 'REVISION_REQUESTED', 'RECALLED'];
/** Độ dài lý do đề nghị huỷ, ký tự. */
const CANCEL_REASON_MIN = 5;
const CANCEL_REASON_MAX = 2000;
/** Độ dài tối đa lý do thu hồi, ký tự. */
const RECALL_REASON_MAX = 500;
/** Số ký tự đầu của lý do đưa vào thông báo. */
const NOTI_EXCERPT_LENGTH = 100;
const BYTES_PER_MB = 1024 * 1024;
const MB_PER_GB = 1024;
/** Thời gian ước tính điền một trường theo kiểu, phút. */
const MINUTES_PER_FIELD: Record<FieldType, number> = {
  TEXT: 0.3,
  TEXTAREA: 1,
  NUMBER: 0.2,
  DATE: 0.3,
  SELECT: 0.2,
  CHECKBOX: 0.2,
  FILE: 1,
};
/** Thứ tự độ ưu tiên khi sắp, khẩn lớn nhất. */
const PRIORITY_RANK = { LOW: 0, NORMAL: 1, HIGH: 2, URGENT: 3 } as const;

// ─── Phiên, tra cứu ───

/** Đọc phiên của lời gọi và kiểm quyền (khi có liệt kê quyền). */
function session(endpoint: EndpointCode, ...anyOf: PermissionCode[]) {
  const context = tenantSession(endpoint);
  if (anyOf.length > 0) requirePermission(endpoint, context.db, context.user, ...anyOf);
  return context;
}

/** Tìm đơn người gọi được xem; không có hoặc ngoài phạm vi → 404 như nhau, không để lộ đơn nào tồn tại. */
function findVisibleTicket(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): MockTicket {
  const ticket = db.tickets.find((candidate) => candidate.id === id);
  if (!ticket || !canViewTicket(db, user, ticket)) fail(endpoint, 404, 'MSG-32');
  return ticket;
}

/** Tìm đơn của chính người gọi; xem được mà không phải người gửi → 403. */
function findOwnTicket(endpoint: EndpointCode, db: TenantDb, user: MockUser, id: number): MockTicket {
  const ticket = findVisibleTicket(endpoint, db, user, id);
  if (ticket.creatorUserId !== user.id) fail(endpoint, 403, 'MSG-30');
  return ticket;
}

/** Phiên bản mẫu đơn của đơn. */
function formOf(db: TenantDb, ticket: MockTicket): MockFormTemplate {
  const form = db.formTemplates.find((candidate) => candidate.id === ticket.formId);
  if (!form) throw new Error(`Dữ liệu mock hỏng: đơn ${ticket.id} trỏ tới mẫu đơn ${ticket.formId} không tồn tại`);
  return form;
}

/** Tên hiển thị của đơn trong câu báo: mã đơn, hoặc tên mẫu đơn khi còn nháp. */
function ticketLabel(db: TenantDb, ticket: MockTicket): string {
  return ticket.ticketCode ?? formOf(db, ticket).formName;
}

/** Đơn không ở trạng thái cần → 409 "đang ở trạng thái …". */
function failWrongStatus(endpoint: EndpointCode, db: TenantDb, ticket: MockTicket): never {
  fail(endpoint, 409, 'MSG-34', { params: { doiTuong: 'Đơn', ten: ticketLabel(db, ticket), trangThai: STATUS_LABELS[ticket.status] } });
}

/** Người trên đơn kèm ảnh đại diện; `null` khi không có. */
function personOf(db: TenantDb, tenantCode: string, userId: number | null): TicketPerson | null {
  const user = db.users.find((candidate) => candidate.id === userId);
  if (!user) return null;
  return { id: user.id, fullName: user.fullName, avatarUrl: resolveAvatarUrl(tenantCode, user.id, user.avatarUrl) };
}

/** Người gửi kèm tên đơn vị, chức danh. */
function creatorOf(db: TenantDb, tenantCode: string, userId: number): TicketCreator {
  const user = db.users.find((candidate) => candidate.id === userId);
  return {
    ...requiredPerson(db, tenantCode, userId),
    departmentName: db.departments.find((department) => department.id === user?.departmentId)?.name ?? null,
    positionName: db.positions.find((position) => position.id === user?.positionId)?.name ?? null,
  };
}

/** Như `personOf` nhưng luôn trả một người — dùng cho người gửi (luôn tồn tại vì không xoá cứng người dùng). */
function requiredPerson(db: TenantDb, tenantCode: string, userId: number): TicketPerson {
  return personOf(db, tenantCode, userId) ?? { id: userId, fullName: '', avatarUrl: null };
}

// ─── Giá trị trường ───

/** Đọc một giá trị gửi lên thành đúng kiểu trường; sai kiểu → `undefined`. Bỏ trống → `null`. */
function coerceValue(field: FormFieldDefinition, raw: unknown): MockTicketValue | undefined {
  if (raw === null || raw === undefined || raw === '') return null;
  switch (field.fieldType) {
    case 'NUMBER':
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
    case 'CHECKBOX':
      if (field.options && field.options.length > 0) {
        return Array.isArray(raw) && raw.every((item) => typeof item === 'string') ? (raw as string[]) : undefined;
      }
      return typeof raw === 'boolean' ? raw : undefined;
    case 'DATE':
      return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : undefined;
    case 'FILE':
      // Tệp không đi trong giá trị — tải lên riêng
      return undefined;
    default:
      return typeof raw === 'string' ? raw : undefined;
  }
}

/**
 * Lọc và đổi kiểu giá trị gửi lên theo trường của phiên bản mẫu đơn: bỏ mã trường lạ và trường tệp; sai kiểu → 400 trỏ đúng
 * ô. Lưu nháp chỉ chặn sai kiểu, không kiểm ràng buộc.
 */
function cleanValues(endpoint: EndpointCode, fields: FormFieldDefinition[], values: TicketValues | undefined): Record<string, MockTicketValue> {
  const result: Record<string, MockTicketValue> = {};
  const wrongKeys: string[] = [];
  for (const field of fields) {
    if (field.fieldType === 'FILE') continue;
    const value = coerceValue(field, values?.[field.fieldKey]);
    if (value === undefined) wrongKeys.push(field.fieldKey);
    else result[field.fieldKey] = value;
  }
  if (wrongKeys.length > 0) {
    fail(endpoint, 400, 'MSG-58', { params: { n: wrongKeys.length }, fields: wrongKeys.map((key) => ({ key, message: '' })) });
  }
  return result;
}

/**
 * Kiểm đủ ràng buộc trước khi gửi, kể cả trường tệp (đếm tệp đã đính kèm của trường). Sai → 400, mỗi ô kèm câu báo lỗi
 * quản trị tự soạn (để trống thì giao diện dùng câu mặc định).
 */
function assertValuesValid(endpoint: EndpointCode, db: TenantDb, ticket: MockTicket, fields: FormFieldDefinition[]): void {
  const errors: { key: string; message: string }[] = [];
  for (const field of fields) {
    let value;
    if (field.fieldType === 'FILE') {
      value = db.ticketAttachments
        .filter((attachment) => attachment.ticketId === ticket.id && attachment.fieldId === field.id)
        .map((attachment) => ({ name: attachment.fileName, size: attachment.fileSize }));
    } else {
      value = ticket.values[field.fieldKey] ?? null;
    }
    if (checkFieldValue(field, value) !== null) errors.push({ key: field.fieldKey, message: field.validation.errorMessage ?? '' });
  }
  if (errors.length > 0) fail(endpoint, 400, 'MSG-58', { params: { n: errors.length }, fields: errors });
}

/** Độ ưu tiên hợp lệ; sai → 400. */
function cleanPriority(endpoint: EndpointCode, priority: unknown) {
  const found = PRIORITIES.find((value) => value === priority);
  if (!found) fail(endpoint, 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'priority', message: '' }] });
  return found;
}

// ─── Dựng dữ liệu trả về ───

/** Một dòng của danh sách đơn lúc `now`. */
function toRow(db: TenantDb, tenantCode: string, ticket: MockTicket, now: number): TicketRow {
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
    currentStep: current ? { stepNo: current.stepNo, stepCount: steps.length, stepName: current.stepName } : null,
    assignee: current ? personOf(db, tenantCode, current.assigneeUserId) : null,
    dueDate: ticket.dueDate,
    overdue: overdueOf(db, ticket, now),
    priority: ticket.priority,
    revisionsLeft: Math.max(0, 3 - ticket.revisionCount),
    lastRevisionComment: ticket.status === 'REVISION_REQUESTED' ? (lastRevision?.comment ?? null) : null,
  };
}

/** Thao tác người xem làm được ngay lúc này trên đơn (phần thu hồi, đề nghị huỷ, tệp — phần xử lý bước làm cùng các màn xử lý). */
function allowedActionsOf(db: TenantDb, user: MockUser, ticket: MockTicket): TicketAction[] {
  if (ticket.creatorUserId !== user.id) return [];
  const actions: TicketAction[] = [];
  const permissions = permissionsOf(db, user);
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
function toAttachment(db: TenantDb, tenantCode: string, attachmentId: number): TicketAttachment | null {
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
function toDetail(db: TenantDb, tenantCode: string, user: MockUser, ticket: MockTicket): TicketDetail {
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

// ─── Danh mục mẫu đơn ───

/** Thời gian điền ước tính của một phiên bản mẫu đơn, phút, ít nhất 1. */
function estimatedMinutesOf(db: TenantDb, formId: number): number {
  const total = fieldsOf(db, formId).reduce((sum, field) => sum + MINUTES_PER_FIELD[field.fieldType], 0);
  return Math.max(1, Math.ceil(total));
}

/** Thẻ mẫu đơn ở trang chọn mẫu đơn. */
function toCatalogForm(db: TenantDb, user: MockUser, form: MockFormTemplate): CatalogForm {
  const versionIds = new Set(db.formTemplates.filter((candidate) => candidate.formCode === form.formCode).map((candidate) => candidate.id));
  const myTicketCount = db.tickets.filter((ticket) => ticket.creatorUserId === user.id && versionIds.has(ticket.formId)).length;
  return {
    id: form.id,
    formCode: form.formCode,
    formName: form.formName,
    description: form.description,
    fieldCount: fieldsOf(db, form.id).length,
    estimatedMinutes: estimatedMinutesOf(db, form.id),
    myTicketCount,
  };
}

/** Gom mẫu đơn theo lĩnh vực theo thứ tự lĩnh vực; mẫu đơn chưa phân loại xếp cuối. */
function groupByCategory(db: TenantDb, user: MockUser, forms: MockFormTemplate[]): CatalogGroup[] {
  const byName = (a: CatalogForm, b: CatalogForm) => b.myTicketCount - a.myTicketCount || a.formName.localeCompare(b.formName, 'vi');
  const groups: CatalogGroup[] = [];
  const categories = [...db.formCategories].sort((a, b) => a.orderIndex - b.orderIndex);
  for (const category of categories) {
    const members = forms.filter((form) => form.categoryId === category.id).map((form) => toCatalogForm(db, user, form));
    if (members.length === 0) continue;
    const icon = FORM_CATEGORY_ICONS.find((name) => name === category.icon) ?? null;
    groups.push({ category: { id: category.id, categoryName: category.categoryName, icon }, forms: members.sort(byName) });
  }
  const uncategorized = forms.filter((form) => !categories.some((category) => category.id === form.categoryId));
  if (uncategorized.length > 0) {
    groups.push({ category: null, forms: uncategorized.map((form) => toCatalogForm(db, user, form)).sort(byName) });
  }
  return groups;
}

// ─── Danh sách đơn ───

/** Các đơn thuộc một phạm vi của người gọi (chưa áp bộ lọc phụ). */
function ticketsInScope(endpoint: EndpointCode, db: TenantDb, user: MockUser, scope: TicketScope, departmentId: number | undefined): MockTicket[] {
  const submitted = db.tickets.filter((ticket) => ticket.status !== 'DRAFT');
  const creatorDepartment = (ticket: MockTicket) => db.users.find((candidate) => candidate.id === ticket.creatorUserId)?.departmentId ?? null;
  switch (scope) {
    case 'mine':
      requirePermission(endpoint, db, user, 'TICKET_VIEW_OWN');
      return db.tickets.filter((ticket) => ticket.creatorUserId === user.id);
    case 'assigned':
      return submitted.filter((ticket) => isHolder(db, user, ticket));
    case 'related':
      return submitted.filter((ticket) => ticket.creatorUserId === user.id || involvedUserIds(db, ticket.id).has(user.id));
    case 'department': {
      requirePermission(endpoint, db, user, 'TICKET_VIEW_DEPT');
      const managed = managedDepartmentTree(db, user.id);
      // Có quyền mà không phụ trách đơn vị được hỏi → không đủ quyền
      if (departmentId !== undefined && !managed.has(departmentId)) fail(endpoint, 403, 'MSG-30');
      return submitted.filter((ticket) => {
        const department = creatorDepartment(ticket);
        return department !== null && managed.has(department);
      });
    }
    case 'all':
      requirePermission(endpoint, db, user, 'TICKET_VIEW_ALL');
      return submitted;
  }
}

/** Nội dung tìm được của một đơn: mã đơn và giá trị các trường. */
function searchableText(ticket: MockTicket): string {
  const parts = Object.values(ticket.values).map((value) => (Array.isArray(value) ? value.join(' ') : String(value ?? '')));
  return [ticket.ticketCode ?? '', ...parts].join(' ');
}

/** Áp bộ lọc phụ của danh sách đơn. */
function applyFilters(db: TenantDb, tickets: MockTicket[], query: TicketListQuery, now: number): MockTicket[] {
  const formCodes = query.formId?.length
    ? new Set(db.formTemplates.filter((form) => query.formId?.includes(form.id)).map((form) => form.formCode))
    : null;
  const departments = query.departmentId === undefined ? null : departmentWithChildren(db, query.departmentId);
  return tickets.filter((ticket) => {
    const form = formOf(db, ticket);
    if (query.q && !matchesQuery(query.q, searchableText(ticket))) return false;
    if (query.status?.length && !query.status.includes(ticket.status)) return false;
    if (query.categoryId?.length && (form.categoryId === null || !query.categoryId.includes(form.categoryId))) return false;
    if (formCodes && !formCodes.has(form.formCode)) return false;
    const submittedDay = ticket.submittedAt ? vietnamDateOf(Date.parse(ticket.submittedAt)) : null;
    if (query.submittedFrom && (submittedDay === null || submittedDay < query.submittedFrom)) return false;
    if (query.submittedTo && (submittedDay === null || submittedDay > query.submittedTo)) return false;
    if (departments) {
      const creatorDepartment = db.users.find((candidate) => candidate.id === ticket.creatorUserId)?.departmentId ?? null;
      if (creatorDepartment === null || !departments.has(creatorDepartment)) return false;
    }
    if (query.overdueOnly && overdueOf(db, ticket, now) !== 'OVERDUE') return false;
    return true;
  });
}

/** Các trường được phép sắp của danh sách đơn. */
const SORT_GETTERS = {
  submittedAt: (row: TicketRow) => row.submittedAt ?? row.updatedAt,
  dueDate: (row: TicketRow) => row.dueDate,
  priority: (row: TicketRow) => PRIORITY_RANK[row.priority],
  ticketCode: (row: TicketRow) => row.ticketCode,
};

/** Thứ tự mặc định của mục "chờ tôi xử lý": quá hạn lên đầu, rồi hạn gần nhất, rồi ưu tiên giảm dần. */
function compareWorkQueue(a: TicketRow, b: TicketRow): number {
  const overdueA = a.overdue === 'OVERDUE' ? 0 : 1;
  const overdueB = b.overdue === 'OVERDUE' ? 0 : 1;
  if (overdueA !== overdueB) return overdueA - overdueB;
  const dueA = a.dueDate ?? '9999';
  const dueB = b.dueDate ?? '9999';
  if (dueA !== dueB) return dueA.localeCompare(dueB);
  return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
}

/** Mã điểm cuối của từng phạm vi danh sách. */
const LIST_ENDPOINT: Record<TicketScope, EndpointCode> = {
  all: 'EP-08-08',
  mine: 'EP-08-09',
  assigned: 'EP-08-10',
  related: 'EP-08-11',
  department: 'EP-08-12',
};

/** Các dòng đơn đã lọc của một phạm vi, chưa sắp. */
function filteredRows(endpoint: EndpointCode, scope: TicketScope, query: TicketListQuery): TicketRow[] {
  const { db, user, tenant } = session(endpoint);
  const now = Date.now();
  const tickets = applyFilters(db, ticketsInScope(endpoint, db, user, scope, query.departmentId), query, now);
  return tickets.map((ticket) => toRow(db, tenant.code, ticket, now));
}

// ─── Tệp ───

/** Một tệp PDF tối giản một trang ghi tên tệp — nội dung của tệp mẫu và tệp không còn trong kho. */
function placeholderPdf(fileName: string): Blob {
  const text = `Tep mau cua du lieu mock: ${fileName.replace(/[^\x20-\x7E]/g, '?')}`;
  const stream = `BT /F1 12 Tf 40 780 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${stream.length} >> stream`,
    stream,
    'endstream endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'trailer << /Root 1 0 R >>',
    '%%EOF',
  ].join('\n');
  return new Blob([pdf], { type: 'application/pdf' });
}

/** Khoá lưu nội dung tệp: theo doanh nghiệp, đơn, tệp — như cây thư mục tách tenant của máy chủ thật. */
function storageKeyOf(tenantCode: string, ticketId: number, attachmentId: number): string {
  return `${tenantCode}/${ticketId}/${attachmentId}`;
}

/** Kiểm đuôi và dung lượng tệp theo ràng buộc của trường; sai → 400 nêu đuôi cho phép, dung lượng tối đa. */
function assertFileAllowed(endpoint: EndpointCode, field: FormFieldDefinition, file: File): void {
  const allowed = field.validation.allowedExtensions ?? [];
  const maxMb = field.validation.maxSizeMb;
  const extension = extensionOf(file.name);
  const sizeMb = file.size / BYTES_PER_MB;
  const badExtension = allowed.length > 0 && !allowed.includes(extension);
  const tooLarge = maxMb !== null && sizeMb > maxMb;
  if (badExtension || tooLarge) {
    fail(endpoint, 400, 'MSG-84', {
      params: { danhSachDuoi: allowed.join(', '), n: maxMb ?? '', duoiThat: extension || '?', kichThuocThat: sizeMb.toFixed(1) },
      fields: [{ key: field.fieldKey, message: '' }],
    });
  }
}

/** Kiểm dung lượng gói còn đủ cho tệp; vượt → 429. */
function assertStorageLeft(endpoint: EndpointCode, tenant: MockTenant, bytes: number): void {
  const storage = storageOf(tenant);
  if (storage.limitMb === null) return;
  if (storage.usedMb + bytes / BYTES_PER_MB > storage.limitMb) {
    fail(endpoint, 429, 'MSG-41', {
      params: { tenGoi: storage.packageName, hanMuc: storage.limitMb / MB_PER_GB, hienTai: (storage.usedMb / MB_PER_GB).toFixed(2) },
    });
  }
}

// ─── Gửi đơn ───

/** Báo người nhận bước vừa giao: thông báo được giao xử lý (kèm thư), hoặc cảnh báo cấu hình cho quản trị doanh nghiệp. */
function announceActivation(db: TenantDb, tenant: MockTenant, ticket: MockTicket, activation: StepActivation | null): void {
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

/** Bộ điều hợp mock của cổng đơn từ. */
export const ticketMockApi: TicketApi = {
  async getCatalog({ q, categoryId }) {
    await delay();
    const { db, user, tenant } = session('EP-08-01', 'TICKET_CREATE');
    const published = db.formTemplates.filter((form) => {
      if (form.status !== 'PUBLISHED') return false;
      if (categoryId !== undefined && form.categoryId !== categoryId) return false;
      return !q || matchesQuery(q, `${form.formName} ${form.description ?? ''}`);
    });
    return { groups: groupByCategory(db, user, published), quota: ticketQuotaOf(tenant) };
  },

  async getComposeForm(formId) {
    await delay();
    const { db, user, tenant } = session('EP-08-02', 'TICKET_CREATE');
    const form = db.formTemplates.find((candidate) => candidate.id === formId);
    if (!form || form.status !== 'PUBLISHED') fail('EP-08-02', 404, 'MSG-32');
    const result: ComposeForm = {
      id: form.id,
      formCode: form.formCode,
      formName: form.formName,
      version: form.version,
      fields: fieldsOf(db, form.id).map(toFieldDefinition),
      requester: creatorOf(db, tenant.code, user.id),
    };
    return result;
  },

  async createDraft(input) {
    await delay();
    const { db, user, tenant } = session('EP-08-03', 'TICKET_CREATE');
    const form = db.formTemplates.find((candidate) => candidate.id === input.formId);
    if (!form || form.status !== 'PUBLISHED') fail('EP-08-03', 404, 'MSG-32');
    const priority = cleanPriority('EP-08-03', input.priority);
    const values = cleanValues('EP-08-03', fieldsOf(db, form.id).map(toFieldDefinition), input.values);
    const now = new Date().toISOString();
    db.seq.ticket += 1;
    const ticket: MockTicket = {
      id: db.seq.ticket,
      ticketCode: null,
      formId: form.id,
      workflowId: null,
      creatorUserId: user.id,
      status: 'DRAFT',
      priority,
      submissionRound: 1,
      revisionCount: 0,
      version: 0,
      values,
      previousValues: null,
      currentStepId: null,
      dueDate: null,
      submittedAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.tickets.push(ticket);
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async updateDraft(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-04', 'TICKET_CREATE');
    const ticket = findOwnTicket('EP-08-04', db, user, id);
    if (!EDITABLE_STATUSES.includes(ticket.status)) failWrongStatus('EP-08-04', db, ticket);
    if (input.version !== ticket.version) fail('EP-08-04', 409, 'MSG-104', { params: { trangThai: STATUS_LABELS[ticket.status] } });
    ticket.priority = cleanPriority('EP-08-04', input.priority);
    ticket.values = cleanValues('EP-08-04', fieldsOf(db, ticket.formId).map(toFieldDefinition), input.values);
    touch(ticket, Date.now());
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async deleteDraft(id) {
    await delay();
    const { db, user, tenant } = session('EP-08-05', 'TICKET_CREATE');
    const ticket = findOwnTicket('EP-08-05', db, user, id);
    if (ticket.status !== 'DRAFT') failWrongStatus('EP-08-05', db, ticket);
    const attachments = db.ticketAttachments.filter((attachment) => attachment.ticketId === ticket.id);
    for (const attachment of attachments) {
      await removeFile(attachment.storageKey);
      addStorageBytes(tenant, -attachment.fileSize);
    }
    db.ticketAttachments = db.ticketAttachments.filter((attachment) => attachment.ticketId !== ticket.id);
    db.tickets = db.tickets.filter((candidate) => candidate.id !== ticket.id);
    saveDb();
  },

  async previewPath(input) {
    await delay();
    const { db, user } = session('EP-08-06', 'TICKET_CREATE');
    const form = db.formTemplates.find((candidate) => candidate.id === input.formId);
    if (!form) fail('EP-08-06', 404, 'MSG-32');
    if (form.workflowId === null) return { steps: [], stepCount: 0, exceedsLimit: false };
    // Bỏ giá trị sai kiểu thay vì báo lỗi — đây chỉ là xem trước trong lúc người dùng còn đang gõ
    const values: Record<string, MockTicketValue> = {};
    for (const field of fieldsOf(db, form.id).map(toFieldDefinition)) {
      const value = coerceValue(field, input.values[field.fieldKey]);
      if (value !== undefined) values[field.fieldKey] = value;
    }
    return previewPath(db, form.workflowId, form.id, values, user, today());
  },

  async submitTicket(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-07', 'TICKET_CREATE');
    const ticket = findOwnTicket('EP-08-07', db, user, id);
    if (ticket.status !== 'DRAFT' && ticket.status !== 'RECALLED') failWrongStatus('EP-08-07', db, ticket);
    if (input.version !== ticket.version) failWrongStatus('EP-08-07', db, ticket);
    const form = formOf(db, ticket);
    // Mẫu đơn đã thu hồi thì nháp tạo từ trước cũng không gửi được; chỉ ra phiên bản mới thì vẫn gửi theo cấu trúc lúc tạo
    if (form.archiveReason === 'WITHDRAWN' || form.workflowId === null) {
      fail('EP-08-07', 409, 'MSG-34', { params: { doiTuong: 'Mẫu đơn', ten: form.formName, trangThai: 'Đã thu hồi' } });
    }
    const fields = fieldsOf(db, form.id).map(toFieldDefinition);
    ticket.values = cleanValues('EP-08-07', fields, input.values);
    touch(ticket, Date.now());
    saveDb();
    assertValuesValid('EP-08-07', db, ticket, fields);

    const isFirstSend = ticket.ticketCode === null;
    const quota = ticketQuotaOf(tenant);
    if (isFirstSend && isTicketQuotaReached(quota)) {
      const [year, month] = quota.month.split('-');
      fail('EP-08-07', 429, 'MSG-42', { params: { tenGoi: quota.packageName, hanMuc: quota.limit ?? '', hienTai: quota.used, thang: `${month}/${year}` } });
    }
    const outcome = submitTicket(db, ticket, form.formCode, form.workflowId, activeAdminIds(db)[0] ?? null, Date.now());
    if (!outcome.ok) {
      const [year, month] = today().split('-');
      fail('EP-08-07', 422, 'MSG-116', { params: { tenMauDon: form.formName, thangNam: `${month}/${year}` } });
    }
    if (isFirstSend) countSubmittedTicket(tenant);
    announceActivation(db, tenant, ticket, outcome.activation);
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async listTickets(scope, query) {
    await delay();
    const endpoint = LIST_ENDPOINT[scope];
    const rows = filteredRows(endpoint, scope, query);
    if (scope === 'assigned' && !query.sort?.length) {
      return paginate(endpoint, [...rows].sort(compareWorkQueue), query, SORT_GETTERS, null);
    }
    return paginate(endpoint, rows, query, SORT_GETTERS, 'submittedAt,desc');
  },

  async exportTickets(scope, query) {
    await delay();
    // Quyền xuất chỉ cho phép xuất, không mở rộng phạm vi — phạm vi vẫn kiểm theo quyền xem của từng danh sách
    session('EP-08-13', 'REPORT_EXPORT');
    const rows = filteredRows('EP-08-13', scope, query);
    const { sorted } = sortRows('EP-08-13', rows, query.sort, SORT_GETTERS, 'submittedAt,desc');
    const header = ['Mã đơn', 'Loại đơn', 'Phiên bản', 'Người gửi', 'Gửi lúc', 'Trạng thái', 'Bước hiện tại', 'Người đang giữ', 'Hạn xử lý'];
    const lines = sorted.map((row) => [
      row.ticketCode ?? '',
      row.form.formName,
      row.form.version,
      row.creator.fullName,
      row.submittedAt ?? '',
      STATUS_LABELS[row.status],
      row.currentStep ? `${row.currentStep.stepNo}/${row.currentStep.stepCount} ${row.currentStep.stepName}` : '',
      row.assignee?.fullName ?? '',
      row.dueDate ?? '',
    ]);
    return toCsvFile(header, lines, `don-tu-${today()}.csv`);
  },

  async getTicket(id) {
    await delay();
    const { db, user, tenant } = session('EP-08-14');
    const ticket = findVisibleTicket('EP-08-14', db, user, id);
    return toDetail(db, tenant.code, user, ticket);
  },

  async getTimeline(id, round) {
    await delay();
    const { db, user, tenant } = session('EP-08-15');
    const ticket = findVisibleTicket('EP-08-15', db, user, id);
    const logs = db.ticketLogs
      .filter((log) => log.ticketId === ticket.id && (round === undefined || log.submissionRound === round))
      .sort((a, b) => a.actionDate.localeCompare(b.actionDate) || a.id - b.id);
    return logs.map(
      (log): TimelineEntry => ({
        id: log.id,
        action: log.action,
        actor: personOf(db, tenant.code, log.actorUserId),
        onBehalfOf: personOf(db, tenant.code, log.onBehalfOfUserId),
        comment: log.comment,
        actionDate: log.actionDate,
        ticketStepId: log.ticketStepId,
        stepName: db.ticketSteps.find((step) => step.id === log.ticketStepId)?.stepName ?? null,
        submissionRound: log.submissionRound,
      }),
    );
  },

  async recallTicket(id, input) {
    await delay();
    const { db, user, tenant } = session('EP-08-23', 'TICKET_CREATE');
    const ticket = findOwnTicket('EP-08-23', db, user, id);
    if (ticket.status !== 'PENDING' || input.version !== ticket.version) failWrongStatus('EP-08-23', db, ticket);
    const reason = input.reason?.trim() || null;
    if (reason && reason.length > RECALL_REASON_MAX) {
      fail('EP-08-23', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'reason', message: '' }] });
    }
    if (hasProcessedStep(db, ticket)) {
      const holder = db.users.find((candidate) => candidate.id === currentStepOf(db, ticket)?.assigneeUserId);
      fail('EP-08-23', 422, 'MSG-101', { params: { hoTenNguoiDangGiuDon: holder?.fullName ?? '' } });
    }
    recallTicket(db, ticket, reason, Date.now());
    saveDb();
    return toDetail(db, tenant.code, user, ticket);
  },

  async requestCancel(id, reason) {
    await delay();
    const { db, user } = session('EP-08-24', 'TICKET_CANCEL');
    const ticket = findOwnTicket('EP-08-24', db, user, id);
    if (ticket.status !== 'PENDING') failWrongStatus('EP-08-24', db, ticket);
    const text = reason.trim();
    if (text.length < CANCEL_REASON_MIN || text.length > CANCEL_REASON_MAX) {
      fail('EP-08-24', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'reason', message: '' }] });
    }
    if (!hasProcessedStep(db, ticket)) fail('EP-08-24', 422, 'MSG-114');
    const holderId = currentStepOf(db, ticket)?.assigneeUserId ?? null;
    const holder = db.users.find((candidate) => candidate.id === holderId);
    if (db.ticketCancelRequests.some((request) => request.ticketId === ticket.id && request.status === 'PENDING')) {
      fail('EP-08-24', 422, 'MSG-102', { params: { hoTen: holder?.fullName ?? '' } });
    }
    const now = Date.now();
    db.seq.cancelRequest += 1;
    db.ticketCancelRequests.push({
      id: db.seq.cancelRequest,
      ticketId: ticket.id,
      requesterUserId: user.id,
      reason: text,
      status: 'PENDING',
      decidedByUserId: null,
      decisionNote: null,
      decidedAt: null,
      createdAt: new Date(now).toISOString(),
    });
    logAction(db, ticket, { action: 'CANCEL_REQUEST', actorUserId: user.id, stepId: ticket.currentStepId, comment: text, at: now });
    touch(ticket, now);
    if (holder) {
      const doneSteps = stepsOfTicket(db, ticket.id).filter((step) => step.status === 'DONE').length;
      pushNotification(db, {
        userId: holder.id,
        type: 'CANCEL_REQUESTED',
        params: { hoTen: user.fullName, maDon: ticket.ticketCode ?? '', n: doneSteps, trich100KyTuDau: text.slice(0, NOTI_EXCERPT_LENGTH) },
        link: '/requests',
      });
    }
    saveDb();
  },

  async uploadAttachment(id, fieldKey, file) {
    await delay();
    const { db, user, tenant } = session('EP-08-43', 'TICKET_CREATE');
    const ticket = findOwnTicket('EP-08-43', db, user, id);
    if (!EDITABLE_STATUSES.includes(ticket.status)) failWrongStatus('EP-08-43', db, ticket);
    const field = fieldsOf(db, ticket.formId)
      .map(toFieldDefinition)
      .find((candidate) => candidate.fieldKey === fieldKey && candidate.fieldType === 'FILE');
    if (!field || field.id === null) fail('EP-08-43', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: fieldKey, message: '' }] });
    assertFileAllowed('EP-08-43', field, file);
    assertStorageLeft('EP-08-43', tenant, file.size);
    db.seq.attachment += 1;
    const attachmentId = db.seq.attachment;
    const storageKey = storageKeyOf(tenant.code, ticket.id, attachmentId);
    await storeFile(storageKey, file);
    db.ticketAttachments.push({
      id: attachmentId,
      ticketId: ticket.id,
      fieldId: field.id,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      fileSize: file.size,
      uploadedBy: user.id,
      uploadedAt: new Date().toISOString(),
      storageKey,
    });
    addStorageBytes(tenant, file.size);
    saveDb();
    const created = toAttachment(db, tenant.code, attachmentId);
    if (!created) throw new Error(`Tệp ${attachmentId} vừa ghi đã mất khỏi dữ liệu mock`);
    return created;
  },

  async downloadAttachment(id, attachmentId): Promise<DownloadedFile> {
    await delay();
    const { db, user } = session('EP-08-44');
    const ticket = findVisibleTicket('EP-08-44', db, user, id);
    const attachment = db.ticketAttachments.find((candidate) => candidate.id === attachmentId && candidate.ticketId === ticket.id);
    if (!attachment) fail('EP-08-44', 404, 'MSG-32');
    const content = await readFile(attachment.storageKey);
    return { blob: content ?? placeholderPdf(attachment.fileName), filename: attachment.fileName };
  },

  async deleteAttachment(id, attachmentId) {
    await delay();
    const { db, user, tenant } = session('EP-08-45', 'TICKET_CREATE');
    const ticket = findOwnTicket('EP-08-45', db, user, id);
    if (!EDITABLE_STATUSES.includes(ticket.status)) failWrongStatus('EP-08-45', db, ticket);
    const attachment = db.ticketAttachments.find((candidate) => candidate.id === attachmentId && candidate.ticketId === ticket.id);
    if (!attachment) fail('EP-08-45', 404, 'MSG-32');
    await removeFile(attachment.storageKey);
    addStorageBytes(tenant, -attachment.fileSize);
    db.ticketAttachments = db.ticketAttachments.filter((candidate) => candidate.id !== attachmentId);
    saveDb();
  },
};
