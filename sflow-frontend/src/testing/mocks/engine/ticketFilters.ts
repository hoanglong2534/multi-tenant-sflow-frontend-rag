/**
 * Phạm vi và bộ lọc danh sách đơn của "máy chủ mock" — danh sách đơn và báo cáo đơn dùng chung một bộ hàm, nên cùng bộ lọc
 * thì hai nơi đếm ra cùng một số. Gồm: đơn thuộc từng phạm vi xem (đơn tôi gửi, chờ tôi xử lý, liên quan, đơn vị, toàn bộ)
 * và các bộ lọc phụ (trạng thái, lĩnh vực, mẫu đơn, khoảng ngày gửi, đơn vị, quá hạn, người xử lý, khoảng ngày kết thúc,
 * khoảng thời gian xử lý).
 */
import type { TicketListQuery, TicketScope } from '@/features/ticket/types/ticket';
import type { EndpointCode } from '@/lib/api/envelope';
import type { ProcessingDurationBucket } from '@/types/enums';

import { requirePermission } from '../guard';
import { fail, vietnamDateOf } from '../mockServer';
import type { MockTicket, MockUser, TenantDb } from '../model';
import { matchesQuery } from '../query';

import { currentStepOf } from './ticketFlow';
import { isAwaitingManualAssign, manualAssignerOf } from './ticketPeople';
import { creatorDepartmentOf, departmentWithChildren, involvedUserIds, isHolder, managedDepartmentTree, overdueOf } from './ticketScope';

const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;
/** Mốc trên của ba khoảng đầu (giờ); đơn dài hơn khoảng cuối thuộc khoảng "trên 7 ngày". */
const BUCKET_UPPER_HOURS: [ProcessingDurationBucket, number][] = [
  ['UNDER_1D', 1 * HOURS_PER_DAY],
  ['D1_TO_3', 3 * HOURS_PER_DAY],
  ['D3_TO_7', 7 * HOURS_PER_DAY],
];

/** Mẫu đơn (phiên bản) của đơn; `undefined` khi dữ liệu hỏng. */
function formOfTicket(db: TenantDb, ticket: MockTicket) {
  return db.formTemplates.find((form) => form.id === ticket.formId);
}

/** Ngày `yyyy-MM-dd` giờ Việt Nam của một mốc ISO; `null` khi chưa có mốc. */
function dayOf(iso: string | null): string | null {
  return iso ? vietnamDateOf(Date.parse(iso)) : null;
}

/** `true` khi ngày nằm trong khoảng; đầu hoặc cuối bỏ trống thì không chặn phía đó. */
function inDayRange(day: string | null, from: string | undefined, to: string | undefined): boolean {
  if (!from && !to) return true;
  if (day === null) return false;
  if (from && day < from) return false;
  return !(to && day > to);
}

/** Số giờ từ lúc gửi tới lúc kết thúc của một đơn; `null` khi đơn chưa kết thúc. */
export function ticketDurationHours(ticket: MockTicket): number | null {
  if (!ticket.submittedAt || !ticket.completedAt) return null;
  return (Date.parse(ticket.completedAt) - Date.parse(ticket.submittedAt)) / HOUR_MS;
}

/** Khoảng thời gian xử lý của một đơn đã kết thúc; `null` khi đơn chưa kết thúc. */
export function durationBucketOf(ticket: MockTicket): ProcessingDurationBucket | null {
  const hours = ticketDurationHours(ticket);
  if (hours === null) return null;
  for (const [bucket, upper] of BUCKET_UPPER_HOURS) {
    if (hours < upper) return bucket;
  }
  return 'OVER_7D';
}

/**
 * `true` khi bước hiện tại về tay người gọi do một uỷ quyền cụ thể (người uỷ quyền khớp, nhận trong khoảng ngày); không
 * lọc theo uỷ quyền thì luôn đúng.
 */
function matchesDelegation(db: TenantDb, user: MockUser, ticket: MockTicket, delegationId: number | undefined): boolean {
  if (delegationId === undefined) return true;
  const delegation = db.approvalDelegations.find((candidate) => candidate.id === delegationId && candidate.toUserId === user.id);
  const current = currentStepOf(db, ticket);
  if (!delegation || !current?.startedAt) return false;
  const day = vietnamDateOf(Date.parse(current.startedAt));
  return current.delegatedFromUserId === delegation.fromUserId && delegation.fromDate <= day && day <= delegation.toDate;
}

/** `true` khi bước hiện tại của đơn là bước giao tay đang chờ chính người này giao việc. */
function awaitsAssignmentBy(db: TenantDb, user: MockUser, ticket: MockTicket): boolean {
  const current = currentStepOf(db, ticket);
  if (ticket.status !== 'PENDING' || !current || !isAwaitingManualAssign(current)) return false;
  return manualAssignerOf(db, ticket, current)?.id === user.id;
}

/** Đơn đã gửi của các đơn vị người này làm trưởng (cả đơn vị con). */
export function managedTickets(db: TenantDb, userId: number): MockTicket[] {
  const managed = managedDepartmentTree(db, userId);
  return db.tickets.filter((ticket) => {
    if (ticket.status === 'DRAFT') return false;
    const department = creatorDepartmentOf(db, ticket);
    return department !== null && managed.has(department);
  });
}

/**
 * Các đơn thuộc một phạm vi của người gọi (chưa áp bộ lọc phụ). Phạm vi đơn vị: có quyền mà hỏi đơn vị mình không phụ trách
 * → 403.
 */
export function ticketsInScope(endpoint: EndpointCode, db: TenantDb, user: MockUser, scope: TicketScope, query: TicketListQuery): MockTicket[] {
  const submitted = db.tickets.filter((ticket) => ticket.status !== 'DRAFT');
  switch (scope) {
    case 'mine':
      requirePermission(endpoint, db, user, 'TICKET_VIEW_OWN');
      return db.tickets.filter((ticket) => ticket.creatorUserId === user.id);
    case 'assigned':
      // Lọc "chờ tôi giao việc" thay hẳn tập việc đang giữ bằng tập đơn có bước giao tay đang chờ chính người gọi giao
      if (query.awaitingMyAssignment) return submitted.filter((ticket) => awaitsAssignmentBy(db, user, ticket));
      return submitted.filter((ticket) => isHolder(db, user, ticket) && matchesDelegation(db, user, ticket, query.delegationId));
    case 'related':
      return submitted.filter((ticket) => ticket.creatorUserId === user.id || involvedUserIds(db, ticket.id).has(user.id));
    case 'department': {
      requirePermission(endpoint, db, user, 'TICKET_VIEW_DEPT');
      const managed = managedDepartmentTree(db, user.id);
      // Có quyền mà không phụ trách đơn vị được hỏi → không đủ quyền
      if (query.departmentId?.some((id) => !managed.has(id))) fail(endpoint, 403, 'MSG-30');
      return managedTickets(db, user.id);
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

/** Khoá các đơn mà một người đã xử lý xong ít nhất một bước, bước hoàn tất trong khoảng ngày cho trước. */
function ticketsHandledBy(db: TenantDb, userId: number, from: string | undefined, to: string | undefined): Set<number> {
  const ids = new Set<number>();
  for (const step of db.ticketSteps) {
    if (step.status !== 'DONE' || step.assigneeUserId !== userId) continue;
    if (inDayRange(dayOf(step.completedAt), from, to)) ids.add(step.ticketId);
  }
  return ids;
}

/** Tập đơn vị (gồm đơn vị con) của bộ lọc đơn vị; `null` khi không lọc. */
function departmentFilterOf(db: TenantDb, departmentIds: number[] | undefined): Set<number> | null {
  if (!departmentIds?.length) return null;
  const result = new Set<number>();
  for (const id of departmentIds) {
    for (const child of departmentWithChildren(db, id)) result.add(child);
  }
  return result;
}

/** Áp bộ lọc phụ của danh sách đơn. `now` để tính quá hạn. */
export function applyTicketFilters(db: TenantDb, tickets: MockTicket[], query: TicketListQuery, now: number): MockTicket[] {
  const formCodes = query.formId?.length
    ? new Set(db.formTemplates.filter((form) => query.formId?.includes(form.id)).map((form) => form.formCode))
    : null;
  const departments = departmentFilterOf(db, query.departmentId);
  const handled = query.handledBy === undefined ? null : ticketsHandledBy(db, query.handledBy, query.handledFrom, query.handledTo);
  return tickets.filter((ticket) => {
    const form = formOfTicket(db, ticket);
    if (query.q && !matchesQuery(query.q, searchableText(ticket))) return false;
    if (query.status?.length && !query.status.includes(ticket.status)) return false;
    if (query.categoryId?.length && (form?.categoryId == null || !query.categoryId.includes(form.categoryId))) return false;
    if (formCodes && (!form || !formCodes.has(form.formCode))) return false;
    if (!inDayRange(dayOf(ticket.submittedAt), query.submittedFrom, query.submittedTo)) return false;
    if (departments) {
      const creatorDepartment = creatorDepartmentOf(db, ticket);
      if (creatorDepartment === null || !departments.has(creatorDepartment)) return false;
    }
    if (query.overdueOnly && overdueOf(db, ticket, now) !== 'OVERDUE') return false;
    if (handled && !handled.has(ticket.id)) return false;
    if (!inDayRange(dayOf(ticket.completedAt), query.completedFrom, query.completedTo)) return false;
    return !(query.duration && durationBucketOf(ticket) !== query.duration);
  });
}
