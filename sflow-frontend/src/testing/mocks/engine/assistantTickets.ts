/**
 * Bốn hàm tra cứu đơn CHỈ ĐỌC của trợ lý ảo: đơn của tôi · chi tiết một đơn · việc đang chờ tôi xử lý · đơn của đơn vị tôi
 * phụ trách. Người hỏi luôn là người trong phiên đăng nhập; mọi hàm dùng chính phạm vi xem đơn của trang đơn từ, nên trợ lý
 * không bao giờ thấy nhiều hơn người hỏi. Tra đơn đơn vị kiểm hai lớp: có quyền xem đơn đơn vị VÀ thật sự làm trưởng.
 */
import type { TicketRef } from '@/features/assistant/types/chat';
import type { AssistantFunction, TicketStepStatus } from '@/types/enums';

import type { MockTicket, MockUser, TenantDb } from '../model';
import { normalizeText } from '../query';
import { permissionsOf } from '../rbac';
import { canSeeTicket, displayDateTime, formOf, STATUS_LABELS } from '../ticketView';

import { currentStepOf, stepsOfTicket } from './ticketFlow';
import { isHolder, managedDepartmentTree } from './ticketScope';

/** Số đơn tối đa liệt kê trong một câu trả lời. */
const MAX_LISTED = 5;
/** Số đơn của đơn vị tối đa liệt kê. */
const MAX_DEPARTMENT_LISTED = 10;
/** Tên tình trạng bước trong bảng chi tiết đơn. */
const STEP_LABELS: Record<TicketStepStatus, string> = {
  WAITING: 'Chưa tới',
  IN_PROGRESS: 'Đang xử lý',
  DONE: 'Đã xong',
  FORWARDED: 'Đã chuyển tiếp',
  SKIPPED: 'Bỏ qua',
};

/** Kết quả một lần tra cứu đơn. */
export interface TicketLookup {
  /** Hàm đã dùng; `null` khi bị từ chối trước khi tra (thiếu quyền hoặc không phụ trách). */
  functionCalled: AssistantFunction | null;
  /** Nội dung trả lời, định dạng cơ bản. */
  content: string;
  /** Mã đơn nhắc tới kèm khoá đơn. */
  ticketRefs: TicketRef[];
}

/** Ngày gửi `dd/MM/yyyy` của đơn. */
function sentDate(ticket: MockTicket): string {
  return ticket.submittedAt ? displayDateTime(ticket.submittedAt).slice(6) : '—';
}

/** Tình trạng hiện tại của đơn: trạng thái, và với đơn đang chờ là bước nào, ai giữ. */
function progressText(db: TenantDb, ticket: MockTicket): string {
  const label = STATUS_LABELS[ticket.status];
  const current = currentStepOf(db, ticket);
  if (ticket.status !== 'PENDING' || !current) return label;
  const total = stepsOfTicket(db, ticket.id).filter((step) => step.status !== 'SKIPPED').length;
  const holder = db.users.find((user) => user.id === current.assigneeUserId)?.fullName;
  const holderText = holder ? `, do ${holder} giữ` : ', đang chờ người nhận';
  return `${label} — bước ${current.stepNo}/${total} "${current.stepName}"${holderText}`;
}

/** Một dòng danh sách đơn: mã, mẫu đơn, ngày gửi, tình trạng. */
function ticketLine(db: TenantDb, ticket: MockTicket): string {
  return `- ${ticket.ticketCode ?? ''} — ${formOf(db, ticket).formName} · gửi ${sentDate(ticket)} · ${progressText(db, ticket)}`;
}

/** Mã đơn kèm khoá của các đơn được nhắc tới. */
function refsOf(tickets: MockTicket[]): TicketRef[] {
  return tickets.filter((ticket) => ticket.ticketCode !== null).map((ticket) => ({ ticketCode: ticket.ticketCode ?? '', ticketId: ticket.id }));
}

/** Đơn đang chờ trước, rồi đơn gửi gần nhất trước. */
function byPendingThenNewest(a: MockTicket, b: MockTicket): number {
  const pendingOrder = Number(b.status === 'PENDING') - Number(a.status === 'PENDING');
  return pendingOrder || (b.submittedAt ?? '').localeCompare(a.submittedAt ?? '');
}

/** Hàm 1 — các đơn người hỏi đã gửi. */
export function myTickets(db: TenantDb, user: MockUser, note: string | null): TicketLookup {
  const tickets = db.tickets.filter((ticket) => ticket.creatorUserId === user.id && ticket.status !== 'DRAFT').sort(byPendingThenNewest);
  const prefix = note ? `${note}\n\n` : '';
  if (tickets.length === 0) return { functionCalled: 'MY_TICKETS', content: `${prefix}Bạn chưa gửi đơn nào.`, ticketRefs: [] };
  const pending = tickets.filter((ticket) => ticket.status === 'PENDING').length;
  const listed = tickets.slice(0, MAX_LISTED);
  const more = tickets.length > listed.length ? `\n\nCòn ${tickets.length - listed.length} đơn cũ hơn ở trang Đơn của tôi.` : '';
  const content = `${prefix}Bạn có **${tickets.length}** đơn đã gửi, **${pending}** đơn đang chờ xử lý:\n${listed.map((ticket) => ticketLine(db, ticket)).join('\n')}${more}`;
  return { functionCalled: 'MY_TICKETS', content, ticketRefs: refsOf(listed) };
}

/** Hàm 2 — chi tiết một đơn theo mã, chỉ khi người hỏi được xem đơn đó. */
export function ticketDetail(db: TenantDb, user: MockUser, ticketCode: string): TicketLookup {
  const ticket = db.tickets.find((candidate) => candidate.ticketCode?.toUpperCase() === ticketCode.toUpperCase());
  // Không có và không được xem trả cùng một câu — không để lộ đơn nào tồn tại
  if (!ticket || !canSeeTicket(db, user, ticket)) {
    return { functionCalled: 'TICKET_DETAIL', content: `Tôi không tìm thấy đơn **${ticketCode}** trong phạm vi bạn được xem.`, ticketRefs: [] };
  }
  const creator = db.users.find((candidate) => candidate.id === ticket.creatorUserId)?.fullName ?? '';
  const steps = stepsOfTicket(db, ticket.id).filter((step) => step.status !== 'SKIPPED');
  const stepRows = steps.map((step) => {
    const holder = db.users.find((candidate) => candidate.id === step.assigneeUserId)?.fullName ?? '—';
    return `| ${step.stepNo} | ${step.stepName} | ${holder} | ${STEP_LABELS[step.status]} |`;
  });
  const content = [
    `Đơn **${ticket.ticketCode}** — ${formOf(db, ticket).formName} của ${creator}, gửi ${sentDate(ticket)}.`,
    `Tình trạng: ${progressText(db, ticket)}.`,
    '',
    '| Bước | Tên bước | Người xử lý | Tình trạng |',
    '| --- | --- | --- | --- |',
    ...stepRows,
  ].join('\n');
  return { functionCalled: 'TICKET_DETAIL', content, ticketRefs: refsOf([ticket]) };
}

/** Hàm 3 — các việc đang chờ chính người hỏi xử lý. */
export function myPendingSteps(db: TenantDb, user: MockUser): TicketLookup {
  const tickets = db.tickets.filter((ticket) => isHolder(db, user, ticket)).sort(byPendingThenNewest);
  if (tickets.length === 0) return { functionCalled: 'MY_PENDING_STEPS', content: 'Hiện không có việc nào đang chờ bạn xử lý.', ticketRefs: [] };
  const lines = tickets.slice(0, MAX_LISTED).map((ticket) => {
    const creator = db.users.find((candidate) => candidate.id === ticket.creatorUserId)?.fullName ?? '';
    const step = currentStepOf(db, ticket);
    const due = ticket.dueDate ? ` · hạn ${displayDateTime(ticket.dueDate)}` : '';
    return `- ${ticket.ticketCode ?? ''} — ${formOf(db, ticket).formName} của ${creator} · bước "${step?.stepName ?? ''}"${due}`;
  });
  return {
    functionCalled: 'MY_PENDING_STEPS',
    content: `Bạn có **${tickets.length}** việc đang chờ xử lý:\n${lines.join('\n')}`,
    ticketRefs: refsOf(tickets.slice(0, MAX_LISTED)),
  };
}

/** Đơn vị được nhắc tên trong câu hỏi (so tên không dấu, tên dài trước để "Phòng Kinh doanh 2" không khớp nhầm). */
function departmentNamedIn(db: TenantDb, question: string) {
  const text = normalizeText(question);
  return [...db.departments].sort((a, b) => b.name.length - a.name.length).find((department) => text.includes(normalizeText(department.name)));
}

/** Hàm 4 — đơn của người thuộc đơn vị người hỏi phụ trách; kiểm quyền VÀ vị trí trưởng đơn vị. */
export function departmentTickets(db: TenantDb, user: MockUser, question: string): TicketLookup {
  const refuse = (content: string): TicketLookup => ({ functionCalled: null, content, ticketRefs: [] });
  if (!permissionsOf(db, user).includes('TICKET_VIEW_DEPT')) {
    return refuse('Bạn không có quyền xem đơn của đơn vị nên tôi không tra cứu được. Tôi chỉ tra được đơn của chính bạn và việc đang chờ bạn xử lý.');
  }
  const managed = managedDepartmentTree(db, user.id);
  if (managed.size === 0) return refuse('Bạn không đang làm trưởng đơn vị nào nên tôi không tra cứu được đơn của đơn vị.');
  const named = departmentNamedIn(db, question);
  if (named && !managed.has(named.id)) return refuse(`Bạn không phụ trách **${named.name}** nên tôi không tra cứu được đơn của đơn vị này.`);
  const scope = named ? new Set([named.id]) : managed;
  const memberIds = new Set(db.users.filter((member) => member.departmentId !== null && scope.has(member.departmentId)).map((member) => member.id));
  const tickets = db.tickets.filter((ticket) => ticket.status !== 'DRAFT' && memberIds.has(ticket.creatorUserId)).sort(byPendingThenNewest);
  if (tickets.length === 0) return { functionCalled: 'DEPARTMENT_TICKETS', content: 'Đơn vị bạn phụ trách chưa có đơn nào.', ticketRefs: [] };
  const listed = tickets.slice(0, MAX_DEPARTMENT_LISTED);
  const pending = tickets.filter((ticket) => ticket.status === 'PENDING').length;
  return {
    functionCalled: 'DEPARTMENT_TICKETS',
    content: `Đơn vị bạn phụ trách có **${tickets.length}** đơn, **${pending}** đơn đang chờ xử lý:\n${listed.map((ticket) => ticketLine(db, ticket)).join('\n')}`,
    ticketRefs: refsOf(listed),
  };
}
