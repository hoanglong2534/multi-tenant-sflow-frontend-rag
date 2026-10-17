/**
 * Phân công người xử lý một bước của đơn — "máy chủ mock" chạy đúng bốn giai đoạn theo thứ tự bắt buộc:
 * (1) giải nhóm theo cách xác định người xử lý → (2) thay người đang uỷ quyền đi vắng → (3) loại người không hợp lệ (bị khoá,
 * chính người gửi, người đã xử lý đơn này) → (4) áp luật chọn khi còn nhiều hơn một người. Thay thế phải chạy TRƯỚC loại trừ:
 * loại trước thì bước chỉ có một người đang đi vắng sẽ ra nhóm rỗng và uỷ quyền không bao giờ có hiệu lực.
 * Nhóm rỗng → người dự phòng của bước, không có thì quản trị doanh nghiệp kèm cảnh báo cấu hình.
 */
import type { AssignmentRuleType } from '@/types/enums';

import type { MockTicket, MockUser, MockWorkflowStep, TenantDb } from '../model';
import { activeAdminIds } from '../rbac';

import { applyDelegations, isWorking, resolveCandidates, type DelegationSwap } from './candidateResolver';

/** Kết quả ba giai đoạn đầu: nhóm ứng viên hợp lệ và các lần thay theo uỷ quyền. */
export interface EligibleCandidates {
  /** Ứng viên còn lại sau khi loại trừ, sắp theo khoá người dùng. */
  candidates: MockUser[];
  /** Các lần thay người theo uỷ quyền ở giai đoạn 2. */
  swaps: DelegationSwap[];
}

/** Kết quả phân công một bước. */
export interface AssignmentResult {
  /** Người nhận bước; `null` khi bước vào hàng đợi chung hoặc chờ trưởng đơn vị giao tay. */
  assigneeUserId: number | null;
  /** Người lẽ ra nhận nhưng đang uỷ quyền đi vắng; `null` khi không thay ai. */
  delegatedFromUserId: number | null;
  /** Luật chọn đã áp; `null` khi nhóm chỉ có một người hoặc phải dùng người dự phòng. */
  assignedByRule: AssignmentRuleType | null;
  /** `true` khi không ai hợp lệ và bước rơi về quản trị doanh nghiệp — phải báo cảnh báo cấu hình. */
  configWarning: boolean;
}

/** Những người đã xử lý đơn này (giữ một bước đã xong hoặc đã chuyển tiếp) — không được giao lại, chống đùn đẩy vòng tròn. */
export function processedUserIds(db: TenantDb, ticketId: number): Set<number> {
  const ids = new Set<number>();
  for (const step of db.ticketSteps) {
    const isFinished = step.status === 'DONE' || step.status === 'FORWARDED';
    if (step.ticketId === ticketId && isFinished && step.assigneeUserId !== null) ids.add(step.assigneeUserId);
  }
  return ids;
}

/**
 * Ba giai đoạn đầu cho một bước: giải nhóm, thay theo uỷ quyền, loại người không hợp lệ. Không ghi gì — trang soạn đơn dùng
 * để xem trước người xử lý.
 * @param onDate ngày giao việc `yyyy-MM-dd`, để tra uỷ quyền đang hiệu lực.
 */
export function eligibleCandidates(db: TenantDb, definition: MockWorkflowStep, creator: MockUser, excludedIds: Set<number>, onDate: string): EligibleCandidates {
  const resolved = resolveCandidates(db, definition, creator, excludedIds);
  const { candidates, delegationsApplied } = applyDelegations(db, resolved, onDate);
  const eligible = candidates.filter((user) => isWorking(user) && user.id !== creator.id && !excludedIds.has(user.id));
  eligible.sort((a, b) => a.id - b.id);
  return { candidates: eligible, swaps: delegationsApplied };
}

/** Số việc đang tồn của một người: bước đang giữ mà chưa xong. */
export function openStepCount(db: TenantDb, userId: number): number {
  return db.ticketSteps.filter((step) => step.assigneeUserId === userId && (step.status === 'WAITING' || step.status === 'IN_PROGRESS')).length;
}

/** Lần gần nhất một người được giao việc (mốc nhận bước lớn nhất); chưa được giao lần nào → chuỗi rỗng, đứng trước mọi mốc. */
function lastAssignedAt(db: TenantDb, userId: number): string {
  let latest = '';
  for (const step of db.ticketSteps) {
    if (step.assigneeUserId === userId && step.startedAt && step.startedAt > latest) latest = step.startedAt;
  }
  return latest;
}

/** Chia đều: lấy người đứng sau người được giao gần nhất trong nhóm (sắp theo khoá), rồi dời con trỏ xoay vòng. */
function pickRoundRobin(definition: MockWorkflowStep, candidates: MockUser[]): MockUser {
  const lastIndex = candidates.findIndex((user) => user.id === definition.lastAssignedUserId);
  const chosen = candidates[(lastIndex + 1) % candidates.length] as MockUser;
  definition.lastAssignedUserId = chosen.id;
  return chosen;
}

/** Cân tải: người ít việc tồn nhất; bằng nhau thì người lâu chưa được giao nhất. */
function pickLeastLoaded(db: TenantDb, candidates: MockUser[]): MockUser {
  const ranked = candidates.map((user) => ({ user, load: openStepCount(db, user.id), lastAt: lastAssignedAt(db, user.id) }));
  ranked.sort((a, b) => a.load - b.load || a.lastAt.localeCompare(b.lastAt));
  return (ranked[0] as (typeof ranked)[number]).user;
}

/** Người nhận khi nhóm rỗng: người dự phòng của bước, không có thì quản trị doanh nghiệp đầu tiên còn hoạt động. */
function fallbackOf(db: TenantDb, definition: MockWorkflowStep): AssignmentResult {
  const fallback = db.users.find((user) => user.id === definition.fallbackUserId);
  if (fallback && isWorking(fallback)) {
    return { assigneeUserId: fallback.id, delegatedFromUserId: null, assignedByRule: null, configWarning: false };
  }
  const adminId = activeAdminIds(db)[0] ?? null;
  return { assigneeUserId: adminId, delegatedFromUserId: null, assignedByRule: null, configWarning: true };
}

/** Người đã chọn có phải người thay theo uỷ quyền không — trả người được thay mặt. */
function delegatedFromOf(swaps: DelegationSwap[], chosenId: number): number | null {
  return swaps.find((swap) => swap.toUserId === chosenId)?.fromUserId ?? null;
}

/**
 * Phân công một bước của đơn qua bốn giai đoạn. Luật chia đều dời con trỏ xoay vòng của bước quy trình (máy chủ thật khoá
 * dòng bước khi làm việc này).
 * @param onDate ngày giao việc `yyyy-MM-dd`.
 */
export function assignStep(db: TenantDb, ticket: MockTicket, definition: MockWorkflowStep, onDate: string): AssignmentResult {
  const creator = db.users.find((user) => user.id === ticket.creatorUserId);
  if (!creator) return fallbackOf(db, definition);
  const { candidates, swaps } = eligibleCandidates(db, definition, creator, processedUserIds(db, ticket.id), onDate);
  if (candidates.length === 0) return fallbackOf(db, definition);

  if (candidates.length === 1) {
    const only = candidates[0] as MockUser;
    return { assigneeUserId: only.id, delegatedFromUserId: delegatedFromOf(swaps, only.id), assignedByRule: null, configWarning: false };
  }

  const rule = definition.assignmentRuleType;
  if (rule === 'QUEUE' || rule === 'MANUAL') {
    return { assigneeUserId: null, delegatedFromUserId: null, assignedByRule: rule, configWarning: false };
  }
  let chosen: MockUser;
  if (rule === 'ROUND_ROBIN') {
    chosen = pickRoundRobin(definition, candidates);
  } else if (rule === 'LOAD_BALANCING') {
    chosen = pickLeastLoaded(db, candidates);
  } else {
    // Quy trình đang dùng luôn có luật chọn cho bước nhiều người; dữ liệu hỏng thì lấy người đầu cho đơn khỏi kẹt
    chosen = candidates[0] as MockUser;
  }
  return { assigneeUserId: chosen.id, delegatedFromUserId: delegatedFromOf(swaps, chosen.id), assignedByRule: rule, configWarning: false };
}
