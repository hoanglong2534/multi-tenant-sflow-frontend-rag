/**
 * Giải nhóm người có thể xử lý một bước của "máy chủ mock" — hai giai đoạn đầu của thứ tự phân công: (1) giải nhóm theo
 * cách xác định người xử lý, (2) thay người đang uỷ quyền đi vắng bằng người được uỷ quyền. Xem trước ở trang cấu hình bước
 * và lúc gửi đơn (assignment.ts) cùng dùng hàm này, nên kết quả xem trước không lệch kết quả thật.
 */
import type { ApproverType } from '@/types/enums';

import type { MockDelegation, MockUser, TenantDb } from '../model';
import { isListed } from '../rbac';

/** Cấu hình người xử lý cần giải. */
export interface ApproverConfig {
  /** Cách xác định nhóm. */
  approverType: ApproverType;
  /** Ngưỡng bậc khi theo cấp bậc. */
  approverRankLevel: number | null;
  /** Người cụ thể. */
  approverUserId: number | null;
  /** Vai trò. */
  approverRoleId: number | null;
  /** Bộ phận. */
  handlingDepartmentId: number | null;
}

/**
 * Cách xác định này có thể ra nhiều hơn một người không — khi có thì bắt buộc chọn luật chọn trước khi xuất bản.
 * Trưởng đơn vị và người cụ thể luôn ra đúng một người; ba cách còn lại coi là có thể nhiều, kể cả khi hôm nay chỉ có
 * một người thoả, vì nhân sự thay đổi.
 */
export function mayResolveMany(approverType: ApproverType): boolean {
  return approverType === 'RANK_THRESHOLD' || approverType === 'SPECIFIC_ROLE' || approverType === 'DEPARTMENT_POOL';
}

/** Người còn làm việc: đang hoạt động và chưa bị xoá khỏi danh sách nhân viên. */
export function isWorking(user: MockUser): boolean {
  return isListed(user) && user.status === 'ACTIVE';
}

/**
 * Trưởng đơn vị gần nhất tính từ một đơn vị: đơn vị chưa có trưởng, trưởng đã nghỉ hoặc nằm trong tập bỏ qua thì đi ngược
 * lên đơn vị cha.
 * @param skippedIds người không được chọn (chính người hỏi, người đã xử lý đơn) — gặp thì leo tiếp lên cấp trên.
 * @returns trưởng đơn vị; `undefined` khi cả nhánh lên tới gốc không có ai hợp lệ.
 */
export function nearestManagerFrom(db: TenantDb, departmentId: number | null, skippedIds: Set<number> = new Set()): MockUser | undefined {
  let currentId = departmentId;
  while (currentId !== null) {
    const department = db.departments.find((candidate) => candidate.id === currentId);
    if (!department) return undefined;
    const manager = db.users.find((user) => user.id === department.managerId);
    if (manager && isWorking(manager) && !skippedIds.has(manager.id)) return manager;
    currentId = department.parentId;
  }
  return undefined;
}

/**
 * Trưởng đơn vị gần nhất của một người (bỏ qua chính người đó) — bước "trưởng đơn vị của người gửi", người quyết đề nghị
 * chuyển việc.
 * @param skippedIds người không được chọn thêm, ví dụ người đã xử lý đơn.
 */
export function nearestManagerOf(db: TenantDb, person: MockUser, skippedIds: Set<number> = new Set()): MockUser | undefined {
  return nearestManagerFrom(db, person.departmentId, new Set([...skippedIds, person.id]));
}

/** Bậc chức danh của một người; `null` khi chưa xếp chức danh. */
function rankOf(db: TenantDb, user: MockUser): number | null {
  return db.positions.find((position) => position.id === user.positionId)?.rankLevel ?? null;
}

/**
 * Giai đoạn 1 — giải nhóm theo cách xác định người xử lý. Chỉ lấy người đang làm việc.
 * @param requester người gửi đơn (hoặc người gửi giả định khi xem trước); cần cho cách "trưởng đơn vị của người gửi".
 * @param processedIds người đã xử lý đơn — với cách "trưởng đơn vị", trưởng đã xử lý thì leo lên trưởng đơn vị cấp trên
 *   thay vì để giai đoạn loại trừ làm nhóm rỗng.
 */
export function resolveCandidates(db: TenantDb, config: ApproverConfig, requester: MockUser | null, processedIds: Set<number> = new Set()): MockUser[] {
  const working = db.users.filter(isWorking);
  switch (config.approverType) {
    case 'DEPARTMENT_MANAGER': {
      const manager = requester ? nearestManagerOf(db, requester, processedIds) : undefined;
      return manager ? [manager] : [];
    }
    case 'RANK_THRESHOLD': {
      const threshold = config.approverRankLevel;
      if (threshold === null) return [];
      return working.filter((user) => {
        const rank = rankOf(db, user);
        return rank !== null && rank <= threshold;
      });
    }
    case 'SPECIFIC_USER':
      return working.filter((user) => user.id === config.approverUserId);
    case 'SPECIFIC_ROLE':
      return working.filter((user) => config.approverRoleId !== null && user.roleIds.includes(config.approverRoleId));
    case 'DEPARTMENT_POOL':
      return working.filter((user) => user.departmentId === config.handlingDepartmentId);
  }
}

/** Một lần thay người theo uỷ quyền. */
export interface DelegationSwap {
  /** Người lẽ ra nhận việc nhưng đang uỷ quyền đi vắng. */
  fromUserId: number;
  /** Người được uỷ quyền, nhận việc thay. */
  toUserId: number;
}

/** Uỷ quyền đang có hiệu lực của một người vào ngày `onDate` (`yyyy-MM-dd`); `undefined` khi không có. */
export function activeDelegationOf(db: TenantDb, fromUserId: number, onDate: string): MockDelegation | undefined {
  return db.approvalDelegations.find(
    (delegation) => delegation.isActive && delegation.fromUserId === fromUserId && delegation.fromDate <= onDate && onDate <= delegation.toDate,
  );
}

/**
 * Giai đoạn 2 — thay người đang uỷ quyền đi vắng bằng người được uỷ quyền. Chỉ thay một tầng (người được uỷ quyền cũng đang
 * vắng thì vẫn giữ người đó, không đuổi tiếp để tránh vòng lặp); người thay không còn làm việc thì giữ người cũ. Hai người
 * cùng uỷ quyền cho một người thì người đó chỉ có một lần trong nhóm.
 * @param onDate ngày giao việc, `yyyy-MM-dd` theo giờ Việt Nam.
 */
export function applyDelegations(db: TenantDb, candidates: MockUser[], onDate: string): { candidates: MockUser[]; delegationsApplied: DelegationSwap[] } {
  const result: MockUser[] = [];
  const delegationsApplied: DelegationSwap[] = [];
  for (const candidate of candidates) {
    const delegation = activeDelegationOf(db, candidate.id, onDate);
    const substitute = delegation ? db.users.find((user) => user.id === delegation.toUserId) : undefined;
    const chosen = substitute && isWorking(substitute) ? substitute : candidate;
    if (chosen !== candidate) delegationsApplied.push({ fromUserId: candidate.id, toUserId: chosen.id });
    if (!result.some((user) => user.id === chosen.id)) result.push(chosen);
  }
  return { candidates: result, delegationsApplied };
}
