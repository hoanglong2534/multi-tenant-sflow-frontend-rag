/**
 * Phạm vi xem đơn của "máy chủ mock": ai thấy đơn nào. Người gửi và người từng giữ một bước luôn thấy; trưởng đơn vị có
 * quyền xem đơn đơn vị thấy đơn của người thuộc đơn vị mình THẬT SỰ phụ trách (cả đơn vị con) — có quyền mà không phụ trách
 * thì không thấy; người có quyền xem toàn bộ thấy mọi đơn đã gửi. Đơn nháp chỉ người gửi thấy.
 */
import type { PermissionCode } from '@/config/permissions';

import type { MockTicket, MockUser, TenantDb } from '../model';
import { permissionsOf } from '../rbac';

/** Thêm mọi đơn vị con cháu vào tập đơn vị cho sẵn (lặp tới khi không thêm được đơn vị nào). */
function withDescendants(db: TenantDb, ids: Set<number>): Set<number> {
  const result = new Set(ids);
  let added = true;
  while (added) {
    added = false;
    for (const department of db.departments) {
      if (department.parentId !== null && result.has(department.parentId) && !result.has(department.id)) {
        result.add(department.id);
        added = true;
      }
    }
  }
  return result;
}

/** Khoá các đơn vị một người làm trưởng, cộng mọi đơn vị con cháu của chúng. */
export function managedDepartmentTree(db: TenantDb, userId: number): Set<number> {
  const managed = db.departments.filter((department) => department.managerId === userId).map((department) => department.id);
  return withDescendants(db, new Set(managed));
}

/** Khoá một đơn vị cùng mọi đơn vị con cháu của nó. */
export function departmentWithChildren(db: TenantDb, departmentId: number): Set<number> {
  return withDescendants(db, new Set([departmentId]));
}

/** Những người từng giữ một bước của đơn (kể cả người được thay mặt) — họ thấy đơn trong mục "liên quan tới tôi". */
export function involvedUserIds(db: TenantDb, ticketId: number): Set<number> {
  const ids = new Set<number>();
  for (const step of db.ticketSteps) {
    if (step.ticketId !== ticketId || step.startedAt === null) continue;
    if (step.assigneeUserId !== null) ids.add(step.assigneeUserId);
    if (step.delegatedFromUserId !== null) ids.add(step.delegatedFromUserId);
  }
  for (const log of db.ticketLogs) {
    if (log.ticketId === ticketId) ids.add(log.actorUserId);
  }
  return ids;
}

/** Đơn vị của người gửi đơn; `null` khi người gửi chưa xếp đơn vị. */
export function creatorDepartmentOf(db: TenantDb, ticket: MockTicket): number | null {
  return db.users.find((user) => user.id === ticket.creatorUserId)?.departmentId ?? null;
}

/** `true` khi người này gửi hoặc từng xử lý đơn. */
export function isRelated(db: TenantDb, user: MockUser, ticket: MockTicket): boolean {
  return ticket.creatorUserId === user.id || involvedUserIds(db, ticket.id).has(user.id);
}

/** `true` khi đơn đang chờ đúng người này xử lý (đang giữ bước hiện tại). */
export function isHolder(db: TenantDb, user: MockUser, ticket: MockTicket): boolean {
  const current = db.ticketSteps.find((step) => step.id === ticket.currentStepId);
  return current !== undefined && current.assigneeUserId === user.id && ticket.status === 'PENDING';
}

/**
 * `true` khi người này được xem đơn. Đơn nháp chỉ người gửi xem. Đơn đã gửi: người gửi, người từng xử lý, trưởng đơn vị của
 * người gửi (có quyền xem đơn đơn vị), người có quyền xem toàn bộ.
 */
export function canViewTicket(db: TenantDb, user: MockUser, ticket: MockTicket): boolean {
  if (ticket.creatorUserId === user.id) return true;
  if (ticket.status === 'DRAFT') return false;
  if (isRelated(db, user, ticket)) return true;
  const permissions: PermissionCode[] = permissionsOf(db, user);
  if (permissions.includes('TICKET_VIEW_ALL')) return true;
  if (!permissions.includes('TICKET_VIEW_DEPT')) return false;
  const departmentId = creatorDepartmentOf(db, ticket);
  return departmentId !== null && managedDepartmentTree(db, user.id).has(departmentId);
}

const NEAR_DEADLINE_SHARE = 0.25;

/**
 * Mức gấp về hạn của đơn lúc `now`: đã quá hạn · còn dưới một phần tư thời hạn của bước · không gấp. Đơn đã kết thúc hoặc
 * bước không đặt hạn → không gấp.
 */
export function overdueOf(db: TenantDb, ticket: MockTicket, now: number): 'OVERDUE' | 'NEAR' | null {
  if (ticket.status !== 'PENDING' || ticket.dueDate === null) return null;
  const due = Date.parse(ticket.dueDate);
  if (due < now) return 'OVERDUE';
  const current = db.ticketSteps.find((step) => step.id === ticket.currentStepId);
  const startText = current?.startedAt ?? ticket.updatedAt;
  const window = due - Date.parse(startText);
  if (window > 0 && due - now < window * NEAR_DEADLINE_SHARE) return 'NEAR';
  return null;
}
