/**
 * Đếm đơn cho các màn khác của "máy chủ mock": số đơn theo phiên bản và theo mã mẫu đơn, số đơn đang chạy của một quy
 * trình, thống kê đơn của một người. Chỉ đếm đơn đã gửi — đơn nháp chưa phải đơn thật.
 */
import type { MockTicket, TenantDb } from '../model';

/** Đơn đã gửi (không tính nháp). */
function submittedTickets(db: TenantDb): MockTicket[] {
  return db.tickets.filter((ticket) => ticket.status !== 'DRAFT');
}

/** `true` khi đơn còn đang chạy: chờ xử lý hoặc chờ hiệu chỉnh. */
export function isRunning(ticket: MockTicket): boolean {
  return ticket.status === 'PENDING' || ticket.status === 'REVISION_REQUESTED';
}

/** Số đơn đã gửi neo vào đúng một phiên bản mẫu đơn. */
export function ticketCountOfVersion(db: TenantDb, formId: number): number {
  return submittedTickets(db).filter((ticket) => ticket.formId === formId).length;
}

/** Khoá mọi phiên bản cùng mã mẫu đơn. */
function versionIdsOf(db: TenantDb, formCode: string): Set<number> {
  return new Set(db.formTemplates.filter((form) => form.formCode === formCode).map((form) => form.id));
}

/** Số đơn đã gửi theo mọi phiên bản của một mã mẫu đơn. */
export function ticketCountOfCode(db: TenantDb, formCode: string): number {
  const versionIds = versionIdsOf(db, formCode);
  return submittedTickets(db).filter((ticket) => versionIds.has(ticket.formId)).length;
}

/** Số đơn đang chạy theo mọi phiên bản của một mã mẫu đơn. */
export function runningTicketCountOfCode(db: TenantDb, formCode: string): number {
  const versionIds = versionIdsOf(db, formCode);
  return db.tickets.filter((ticket) => versionIds.has(ticket.formId) && isRunning(ticket)).length;
}

/** Số đơn đang chạy trên một quy trình. */
export function runningTicketCountOfWorkflow(db: TenantDb, workflowId: number): number {
  return db.tickets.filter((ticket) => ticket.workflowId === workflowId && isRunning(ticket)).length;
}

/** Thống kê đơn của một người: đơn đã gửi, bước đã xử lý, việc đang giữ chưa xong. */
export function ticketStatsOf(db: TenantDb, userId: number): { submitted: number; processed: number; pending: number } {
  const submitted = submittedTickets(db).filter((ticket) => ticket.creatorUserId === userId).length;
  const processed = db.ticketSteps.filter((step) => step.assigneeUserId === userId && (step.status === 'DONE' || step.status === 'FORWARDED')).length;
  const pending = db.ticketSteps.filter((step) => step.assigneeUserId === userId && step.status === 'IN_PROGRESS').length;
  return { submitted, processed, pending };
}
