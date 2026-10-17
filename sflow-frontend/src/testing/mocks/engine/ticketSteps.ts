/**
 * Sinh danh sách bước của một đơn lúc gửi — "máy chủ mock" chạy đúng thuật toán sinh bước: duyệt các bước quy trình theo
 * thứ tự, bỏ bước có điều kiện áp dụng không thoả với dữ liệu người gửi điền, đánh số lại liên tục. Xem trước đường đi ở
 * trang soạn đơn dùng chung phần đánh giá này, nên đường đi xem trước khớp đường đi thật.
 */
import type { FieldType } from '@/types/enums';

import type { MockFormField, MockTicket, MockTicketStep, MockTicketValue, MockUser, MockWorkflowStep, TenantDb } from '../model';

import { eligibleCandidates } from './assignment';
import { evaluateConditions } from './conditionEvaluator';
import { fieldsOf } from './formVersions';
import { stepsOf } from './workflowValidation';

/** Số bước tối đa một đơn được có. */
export const MAX_TICKET_STEPS = 7;

/** Một bước quy trình kèm kết quả đánh giá điều kiện với dữ liệu của đơn. */
export interface PlannedStep {
  /** Bước quy trình. */
  definition: MockWorkflowStep;
  /** `true` khi bước áp dụng cho đơn này. */
  applies: boolean;
}

/** Đổi giá trị trường của đơn thành chuỗi để so với giá trị điều kiện; bỏ trống → `undefined`. */
function toConditionText(value: MockTicketValue | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) return value.join(',');
  return String(value);
}

/** Bản đồ mã trường → chuỗi giá trị, dùng cho hàm đánh giá điều kiện. */
function conditionValues(values: Record<string, MockTicketValue>): Record<string, string | undefined> {
  const result: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(values)) result[key] = toConditionText(value);
  return result;
}

/** Hàm tra kiểu trường theo mã trường của một phiên bản mẫu đơn; mã lạ coi là chữ ngắn. */
function fieldTypeLookup(fields: MockFormField[]): (fieldKey: string) => FieldType {
  return (fieldKey) => fields.find((field) => field.fieldKey === fieldKey)?.fieldType ?? 'TEXT';
}

/**
 * Đánh giá mọi bước của quy trình với dữ liệu của đơn.
 * @returns từng bước quy trình theo thứ tự kèm cờ áp dụng; quy trình không có bước → rỗng.
 */
export function planSteps(db: TenantDb, workflowId: number, formId: number, values: Record<string, MockTicketValue>): PlannedStep[] {
  const fieldTypeOf = fieldTypeLookup(fieldsOf(db, formId));
  const textValues = conditionValues(values);
  return stepsOf(db, workflowId).map((definition) => {
    const conditions = db.stepConditions.filter((condition) => condition.stepId === definition.id).sort((a, b) => a.orderIndex - b.orderIndex);
    const { applies } = evaluateConditions(conditions, textValues, fieldTypeOf);
    return { definition, applies };
  });
}

/**
 * Ghi các bước áp dụng của đơn vào bảng bước, trạng thái chờ tới lượt, đánh số 1 → n.
 * @returns các bước vừa ghi theo thứ tự.
 */
export function createTicketSteps(db: TenantDb, ticket: MockTicket, planned: PlannedStep[]): MockTicketStep[] {
  const created: MockTicketStep[] = [];
  for (const { definition, applies } of planned) {
    if (!applies) continue;
    db.seq.ticketStep += 1;
    const step: MockTicketStep = {
      id: db.seq.ticketStep,
      ticketId: ticket.id,
      stepNo: created.length + 1,
      workflowStepId: definition.id,
      stepName: definition.stepName,
      stepType: definition.stepType,
      assigneeUserId: null,
      delegatedFromUserId: null,
      assignedByRule: null,
      createdFrom: 'RULE',
      createdByUserId: null,
      status: 'WAITING',
      dueDate: null,
      startedAt: null,
      completedAt: null,
    };
    db.ticketSteps.push(step);
    created.push(step);
  }
  return created;
}

/** Một bước của đường đi xem trước. */
export interface PreviewStep {
  /** Thứ tự bước trong quy trình. */
  stepOrder: number;
  /** Tên bước. */
  stepName: string;
  /** `true` khi bước áp dụng với dữ liệu đang nhập. */
  applies: boolean;
  /** Tên người sẽ nhận khi nhóm ra đúng một người; `null` khi nhiều người, chưa biết hoặc bước không áp dụng. */
  expectedAssignee: string | null;
}

/**
 * Xem trước đường đi của đơn với dữ liệu đang nhập — không ghi gì. Người nhận dự kiến chỉ hiện khi ba giai đoạn đầu của
 * phân công ra đúng một người.
 * @param onDate ngày dự kiến gửi `yyyy-MM-dd`, để tra uỷ quyền.
 */
export function previewPath(
  db: TenantDb,
  workflowId: number,
  formId: number,
  values: Record<string, MockTicketValue>,
  creator: MockUser,
  onDate: string,
): { steps: PreviewStep[]; stepCount: number; exceedsLimit: boolean } {
  const planned = planSteps(db, workflowId, formId, values);
  const steps = planned.map(({ definition, applies }) => {
    let expectedAssignee: string | null = null;
    if (applies) {
      const { candidates } = eligibleCandidates(db, definition, creator, new Set(), onDate);
      expectedAssignee = candidates.length === 1 ? (candidates[0]?.fullName ?? null) : null;
    }
    return { stepOrder: definition.stepOrder, stepName: definition.stepName, applies, expectedAssignee };
  });
  const stepCount = steps.filter((step) => step.applies).length;
  return { steps, stepCount, exceedsLimit: stepCount > MAX_TICKET_STEPS };
}
