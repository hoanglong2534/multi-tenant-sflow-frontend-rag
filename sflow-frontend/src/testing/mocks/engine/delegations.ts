/**
 * Quy tắc uỷ quyền phê duyệt của "máy chủ mock": trạng thái hiệu lực tính từ ngày (đang hiệu lực, sắp tới, đã kết thúc,
 * đã huỷ), kiểm chồng lấn với uỷ quyền khác của chính mình, kiểm vòng (người kia đang uỷ quyền ngược lại trong khoảng
 * trùng), đếm số bước đã giao theo một uỷ quyền.
 */
import type { MockDelegation, TenantDb } from '../model';

/** Trạng thái hiệu lực của một uỷ quyền vào một ngày. */
export type DelegationState = 'ACTIVE' | 'UPCOMING' | 'ENDED' | 'CANCELLED';

/** Trạng thái hiệu lực của uỷ quyền vào ngày `onDate` (`yyyy-MM-dd`). Huỷ sớm thì là đã huỷ dù còn trong khoảng. */
export function delegationStateOf(delegation: MockDelegation, onDate: string): DelegationState {
  if (!delegation.isActive) return 'CANCELLED';
  if (onDate < delegation.fromDate) return 'UPCOMING';
  if (onDate > delegation.toDate) return 'ENDED';
  return 'ACTIVE';
}

/** `true` khi hai khoảng ngày (tính cả hai đầu) có ít nhất một ngày chung. */
function rangesOverlap(fromA: string, toA: string, fromB: string, toB: string): boolean {
  return fromA <= toB && fromB <= toA;
}

/** `true` khi uỷ quyền còn có thể có hiệu lực (chưa huỷ, chưa kết thúc). */
function isLive(delegation: MockDelegation, onDate: string): boolean {
  const state = delegationStateOf(delegation, onDate);
  return state === 'ACTIVE' || state === 'UPCOMING';
}

/**
 * Uỷ quyền khác của cùng người uỷ quyền mà khoảng ngày chồng lên khoảng mới; `undefined` khi không chồng.
 * @param exceptId uỷ quyền đang sửa — không so với chính nó.
 */
export function overlappingDelegation(db: TenantDb, fromUserId: number, fromDate: string, toDate: string, onDate: string, exceptId: number | null): MockDelegation | undefined {
  return db.approvalDelegations.find(
    (other) => other.id !== exceptId && other.fromUserId === fromUserId && isLive(other, onDate) && rangesOverlap(fromDate, toDate, other.fromDate, other.toDate),
  );
}

/** Uỷ quyền ngược lại (người được uỷ quyền đang uỷ quyền cho người uỷ quyền) trong khoảng trùng — tạo vòng; `undefined` khi không có. */
export function reverseDelegation(db: TenantDb, fromUserId: number, toUserId: number, fromDate: string, toDate: string, onDate: string): MockDelegation | undefined {
  return db.approvalDelegations.find(
    (other) => other.fromUserId === toUserId && other.toUserId === fromUserId && isLive(other, onDate) && rangesOverlap(fromDate, toDate, other.fromDate, other.toDate),
  );
}

/** Số bước đơn đã giao cho người được uỷ quyền thay mặt người uỷ quyền, trong khoảng ngày của uỷ quyền. */
export function delegatedStepCount(db: TenantDb, delegation: MockDelegation, dayOf: (iso: string) => string): number {
  return db.ticketSteps.filter((step) => {
    if (step.delegatedFromUserId !== delegation.fromUserId || step.assigneeUserId !== delegation.toUserId || step.startedAt === null) return false;
    const day = dayOf(step.startedAt);
    return delegation.fromDate <= day && day <= delegation.toDate;
  }).length;
}
