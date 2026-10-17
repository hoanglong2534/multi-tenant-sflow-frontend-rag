/**
 * Giải nhóm người có thể xử lý một bước của "máy chủ mock" — hai giai đoạn đầu của thứ tự phân công: (1) giải nhóm theo
 * cách xác định người xử lý, (2) thay người đang uỷ quyền đi vắng bằng người được uỷ quyền. Xem trước ở trang cấu hình bước
 * và lúc gửi đơn cùng dùng hàm này. Uỷ quyền chưa có dữ liệu nên giai đoạn 2 hiện chưa thay ai.
 */
import type { ApproverType } from '@/types/enums';

import type { MockUser, TenantDb } from '../model';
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
function isWorking(user: MockUser): boolean {
  return isListed(user) && user.status === 'ACTIVE';
}

/** Trưởng đơn vị của người gửi: đơn vị chưa có trưởng hoặc trưởng chính là người gửi thì đi ngược lên đơn vị cha. */
function managerOf(db: TenantDb, requester: MockUser): MockUser[] {
  let departmentId = requester.departmentId;
  while (departmentId !== null) {
    const department = db.departments.find((candidate) => candidate.id === departmentId);
    if (!department) return [];
    const manager = db.users.find((user) => user.id === department.managerId);
    if (manager && manager.id !== requester.id && isWorking(manager)) return [manager];
    departmentId = department.parentId;
  }
  return [];
}

/** Bậc chức danh của một người; `null` khi chưa xếp chức danh. */
function rankOf(db: TenantDb, user: MockUser): number | null {
  return db.positions.find((position) => position.id === user.positionId)?.rankLevel ?? null;
}

/**
 * Giai đoạn 1 — giải nhóm theo cách xác định người xử lý. Chỉ lấy người đang làm việc.
 * @param requester người gửi đơn (hoặc người gửi giả định khi xem trước); cần cho cách "trưởng đơn vị của người gửi".
 */
export function resolveCandidates(db: TenantDb, config: ApproverConfig, requester: MockUser | null): MockUser[] {
  const working = db.users.filter(isWorking);
  switch (config.approverType) {
    case 'DEPARTMENT_MANAGER':
      return requester ? managerOf(db, requester) : [];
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

/** Giai đoạn 2 — thay người đang uỷ quyền đi vắng. Chưa có bảng uỷ quyền nên trả nguyên nhóm, không thay ai. */
export function applyDelegations(candidates: MockUser[]): { candidates: MockUser[]; delegationsApplied: { fromUserId: number; toUserId: number }[] } {
  return { candidates, delegationsApplied: [] };
}
