/**
 * Ai được làm gì với một bước đơn trong "máy chủ mock": người nhận chuyển tiếp hợp lệ (chưa xử lý đơn, là cấp trên hoặc có
 * bậc chức danh không thấp hơn, đang làm việc), người trưởng đơn vị giao lại việc được, người cùng đơn vị để đề xuất nhận
 * việc, nhóm ứng viên của bước hàng đợi chung (tính lại mỗi lần đọc, không lưu), người quyết đề nghị chuyển việc.
 */
import type { MockTicket, MockTicketStep, MockUser, TenantDb } from '../model';
import { today } from '../mockServer';
import { permissionsOf } from '../rbac';

import { eligibleCandidates, openStepCount, processedUserIds } from './assignment';
import { isWorking, nearestManagerFrom, nearestManagerOf } from './candidateResolver';
import { managedDepartmentTree } from './ticketScope';

/** Một người kèm số việc đang tồn — để chọn người đang rảnh. */
export interface PersonWithLoad {
  /** Người dùng. */
  user: MockUser;
  /** Số bước đang giữ mà chưa xong. */
  openStepCount: number;
}

/** Kiểu chuyển tiếp: chỉ trình cấp trên trong cây tổ chức, hoặc chuyển cho bất kỳ ai đủ thẩm quyền. */
export type ForwardMode = 'ESCALATE' | 'ANY';

/** Bậc chức danh của một người (số nhỏ = bậc cao); `null` khi chưa xếp chức danh. */
function rankOf(db: TenantDb, user: MockUser): number | null {
  return db.positions.find((position) => position.id === user.positionId)?.rankLevel ?? null;
}

/** Trưởng các đơn vị trên đường từ đơn vị của một người lên gốc — cấp trên của người đó trong cây tổ chức. */
export function superiorIdsOf(db: TenantDb, person: MockUser): Set<number> {
  const ids = new Set<number>();
  let departmentId = person.departmentId;
  while (departmentId !== null) {
    const department = db.departments.find((candidate) => candidate.id === departmentId);
    if (!department) break;
    if (department.managerId !== null && department.managerId !== person.id) ids.add(department.managerId);
    departmentId = department.parentId;
  }
  return ids;
}

/** `true` khi bậc chức danh của `target` cao hơn hoặc bằng `actor`; người chưa xếp chức danh coi như thấp nhất. */
function isRankAtLeast(db: TenantDb, target: MockUser, actor: MockUser): boolean {
  const targetRank = rankOf(db, target);
  const actorRank = rankOf(db, actor);
  if (targetRank === null) return false;
  return actorRank === null || targetRank <= actorRank;
}

/** Lý do một người không nhận chuyển tiếp được; `null` khi hợp lệ. */
export type ForwardRejection = { code: 'MSG-98'; stepName: string } | { code: 'MSG-99' } | { code: 'INACTIVE' } | null;

/** Tên bước người này đã xử lý trong đơn; `null` khi chưa xử lý bước nào. */
function processedStepName(db: TenantDb, ticketId: number, userId: number): string | null {
  const step = db.ticketSteps.find(
    (candidate) => candidate.ticketId === ticketId && candidate.assigneeUserId === userId && (candidate.status === 'DONE' || candidate.status === 'FORWARDED'),
  );
  return step?.stepName ?? null;
}

/**
 * Kiểm một người nhận chuyển tiếp theo ba ràng buộc: chưa từng xử lý đơn này (chống đùn đẩy vòng tròn), là cấp trên trong
 * cây tổ chức hoặc có bậc chức danh cao hơn/bằng người chuyển (kiểu "trình cấp trên" chỉ nhận cấp trên), đang làm việc.
 * Người gửi đơn và chính người chuyển coi như đã xử lý.
 */
export function forwardRejectionOf(db: TenantDb, ticket: MockTicket, actor: MockUser, target: MockUser, mode: ForwardMode): ForwardRejection {
  if (!isWorking(target)) return { code: 'INACTIVE' };
  const processedName = processedStepName(db, ticket.id, target.id);
  if (processedName !== null) return { code: 'MSG-98', stepName: processedName };
  if (target.id === actor.id || target.id === ticket.creatorUserId) return { code: 'MSG-98', stepName: '' };
  const isSuperior = superiorIdsOf(db, actor).has(target.id);
  if (mode === 'ESCALATE') return isSuperior ? null : { code: 'MSG-99' };
  return isSuperior || isRankAtLeast(db, target, actor) ? null : { code: 'MSG-99' };
}

/** Những người nhận chuyển tiếp hợp lệ của người đang giữ bước, sắp theo họ tên. */
export function forwardCandidates(db: TenantDb, ticket: MockTicket, actor: MockUser, mode: ForwardMode): MockUser[] {
  return db.users
    .filter((user) => forwardRejectionOf(db, ticket, actor, user, mode) === null)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
}

/** Gắn số việc đang tồn cho từng người. */
export function withLoad(db: TenantDb, users: MockUser[]): PersonWithLoad[] {
  return users.map((user) => ({ user, openStepCount: openStepCount(db, user.id) }));
}

/** Bước quy trình sinh ra bước đơn; `undefined` với bước do chuyển tiếp. */
function definitionOf(db: TenantDb, step: MockTicketStep) {
  return db.workflowSteps.find((candidate) => candidate.id === step.workflowStepId);
}

/** `true` khi bước đang chờ trưởng đơn vị giao tay (luật giao tay, chưa ai giữ). */
export function isAwaitingManualAssign(step: MockTicketStep): boolean {
  return step.status === 'WAITING' && step.assigneeUserId === null && step.assignedByRule === 'MANUAL';
}

/** `true` khi bước đang nằm ở hàng đợi chung chờ người nhận. */
export function isInQueue(step: MockTicketStep): boolean {
  return step.status === 'WAITING' && step.assigneeUserId === null && step.assignedByRule === 'QUEUE';
}

/**
 * Nhóm người có thể nhận một bước hàng đợi chung hoặc được giao tay — tính lại lúc đọc theo ba giai đoạn đầu của phân
 * công (giải nhóm, thay uỷ quyền, loại người không hợp lệ). Không lưu để người mới vào bộ phận nhận được việc tồn.
 */
export function stepCandidates(db: TenantDb, ticket: MockTicket, step: MockTicketStep): MockUser[] {
  const definition = definitionOf(db, step);
  const creator = db.users.find((user) => user.id === ticket.creatorUserId);
  if (!definition || !creator) return [];
  return eligibleCandidates(db, definition, creator, processedUserIds(db, ticket.id), today()).candidates;
}

/** Người giao tay bước chờ phân công: trưởng đơn vị của bộ phận phụ trách bước; bước không gắn bộ phận thì trưởng đơn vị của người gửi. */
export function manualAssignerOf(db: TenantDb, ticket: MockTicket, step: MockTicketStep): MockUser | undefined {
  const departmentId = definitionOf(db, step)?.handlingDepartmentId ?? null;
  if (departmentId !== null) return nearestManagerFrom(db, departmentId);
  const creator = db.users.find((user) => user.id === ticket.creatorUserId);
  return creator ? nearestManagerOf(db, creator) : undefined;
}

/**
 * `true` khi người này được ghi đè người giữ bước hiện tại: có quyền ghi đè và là trưởng đơn vị (kể cả đơn vị cha) của
 * người đang giữ; bước chờ giao tay thì là người được giao tay bước đó.
 */
export function canReassign(db: TenantDb, actor: MockUser, ticket: MockTicket, step: MockTicketStep): boolean {
  if (ticket.status !== 'PENDING' || !permissionsOf(db, actor).includes('TICKET_REASSIGN')) return false;
  if (isAwaitingManualAssign(step)) return manualAssignerOf(db, ticket, step)?.id === actor.id;
  if (step.status !== 'IN_PROGRESS' || step.assigneeUserId === null) return false;
  const holder = db.users.find((user) => user.id === step.assigneeUserId);
  if (!holder || holder.departmentId === null || holder.id === actor.id) return false;
  return managedDepartmentTree(db, actor.id).has(holder.departmentId);
}

/**
 * Người nhận mới khi ghi đè: người đang làm việc trong các đơn vị người thực hiện phụ trách, khác người đang giữ. Bước chờ
 * giao tay thì chọn trong nhóm ứng viên của chính bước đó.
 */
export function reassignCandidates(db: TenantDb, actor: MockUser, ticket: MockTicket, step: MockTicketStep): MockUser[] {
  if (isAwaitingManualAssign(step)) return stepCandidates(db, ticket, step);
  const managed = managedDepartmentTree(db, actor.id);
  return db.users
    .filter((user) => isWorking(user) && user.id !== step.assigneeUserId && user.departmentId !== null && managed.has(user.departmentId))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
}

/** Người cùng đơn vị với người đề nghị, đang làm việc, khác chính họ — ô "người đề xuất nhận" khi xin chuyển việc. */
export function transferCandidates(db: TenantDb, requester: MockUser): MockUser[] {
  if (requester.departmentId === null) return [];
  return db.users
    .filter((user) => isWorking(user) && user.id !== requester.id && user.departmentId === requester.departmentId)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
}

/** Người quyết đề nghị chuyển việc: trưởng đơn vị gần nhất của người đề nghị; `undefined` khi cả nhánh chưa có trưởng. */
export function transferDeciderOf(db: TenantDb, requester: MockUser): MockUser | undefined {
  return nearestManagerOf(db, requester);
}

/** `true` khi bước được nhận từ hàng đợi rồi chưa có thao tác xử lý nào — còn trả về hàng đợi được. */
export function canRelease(db: TenantDb, step: MockTicketStep): boolean {
  if (step.status !== 'IN_PROGRESS' || step.assignedByRule !== 'QUEUE') return false;
  const handled = ['APPROVE', 'REJECT', 'REQUEST_REVISION', 'FORWARD', 'TRANSFER_REQUEST'];
  return !db.ticketLogs.some((log) => log.ticketStepId === step.id && handled.includes(log.action));
}
