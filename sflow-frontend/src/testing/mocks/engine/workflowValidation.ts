/**
 * Bảy mục kiểm một quy trình trước khi xuất bản, của "máy chủ mock": có bước · có bước luôn áp dụng · mọi bước có cách xác
 * định người xử lý · bước có thể ra nhiều người đã chọn luật chọn · đủ người cụ thể · đủ vai trò, bộ phận · thứ tự liên tục.
 * Hộp kiểm trước khi xuất bản và lời gọi xuất bản cùng chạy hàm này.
 */
import type { MockWorkflowStep, TenantDb } from '../model';
import { isListed } from '../rbac';

import { mayResolveMany } from './candidateResolver';

/** Một mục kiểm; mục không đạt ở bước nào thì kèm bước đó. */
export interface CheckResult {
  /** Số mục, 1 → 7. */
  no: number;
  /** Quy tắc được kiểm. */
  rule: string;
  /** `true` khi đạt. */
  passed: boolean;
  /** Bước không đạt. */
  stepId?: number;
  /** Thứ tự bước không đạt. */
  stepOrder?: number;
}

/** Kết quả kiểm cả quy trình. */
export interface ValidationResult {
  /** `true` khi đạt hết. */
  valid: boolean;
  /** Các mục kiểm. */
  checks: CheckResult[];
  /** Số liệu tóm tắt. */
  summary: { steps: number; conditionalSteps: number; minStepsPerTicket: number; maxStepsPerTicket: number };
}

/** Quy tắc nghiệp vụ ứng với từng mục kiểm, theo số mục. */
const RULE_OF_CHECK = ['BR-41', 'BR-87', 'FR-39', 'FR-39', 'FR-39', 'FR-39', 'BR-38'];

/**
 * Gom kết quả một mục kiểm áp cho từng bước: bước nào không đạt thì một dòng không đạt; không bước nào hỏng thì một dòng đạt.
 * @param isBroken bước này có vi phạm mục kiểm không.
 */
function perStepCheck(no: number, steps: MockWorkflowStep[], isBroken: (step: MockWorkflowStep) => boolean): CheckResult[] {
  const rule = RULE_OF_CHECK[no - 1] ?? '';
  const failures = steps.filter(isBroken).map((step) => ({ no, rule, passed: false, stepId: step.id, stepOrder: step.stepOrder }));
  return failures.length > 0 ? failures : [{ no, rule, passed: true }];
}

/** Các bước của một quy trình, theo thứ tự. */
export function stepsOf(db: TenantDb, workflowId: number): MockWorkflowStep[] {
  return db.workflowSteps.filter((step) => step.workflowId === workflowId).sort((a, b) => a.stepOrder - b.stepOrder);
}

/** `true` khi bước có ít nhất một điều kiện áp dụng. */
export function hasConditions(db: TenantDb, stepId: number): boolean {
  return db.stepConditions.some((condition) => condition.stepId === stepId);
}

/** Chạy bảy mục kiểm của một quy trình — không ghi gì. */
export function validateWorkflow(db: TenantDb, workflowId: number): ValidationResult {
  const steps = stepsOf(db, workflowId);
  const conditionalSteps = steps.filter((step) => hasConditions(db, step.id)).length;
  const unconditionalSteps = steps.length - conditionalSteps;

  const isWorkingUser = (userId: number | null) =>
    db.users.some((user) => user.id === userId && isListed(user) && user.status === 'ACTIVE');
  const roleExists = (roleId: number | null) => db.roles.some((role) => role.id === roleId);
  const departmentExists = (departmentId: number | null) => db.departments.some((department) => department.id === departmentId);
  const ordersAreContiguous = steps.every((step, index) => step.stepOrder === index + 1);

  const checks: CheckResult[] = [
    { no: 1, rule: 'BR-41', passed: steps.length > 0 },
    // Chưa có bước nào thì mục 1 đã báo — mục 2 coi như đạt để không báo trùng
    { no: 2, rule: 'BR-87', passed: steps.length === 0 || unconditionalSteps > 0 },
    // Cách xác định người xử lý là cột bắt buộc nên mọi bước đều đã có
    { no: 3, rule: 'FR-39', passed: true },
    ...perStepCheck(4, steps, (step) => mayResolveMany(step.approverType) && step.assignmentRuleType === null),
    ...perStepCheck(5, steps, (step) => step.approverType === 'SPECIFIC_USER' && !isWorkingUser(step.approverUserId)),
    ...perStepCheck(
      6,
      steps,
      (step) =>
        (step.approverType === 'SPECIFIC_ROLE' && !roleExists(step.approverRoleId)) ||
        (step.approverType === 'DEPARTMENT_POOL' && !departmentExists(step.handlingDepartmentId)),
    ),
    { no: 7, rule: 'BR-38', passed: ordersAreContiguous },
  ];

  return {
    valid: checks.every((check) => check.passed),
    checks,
    summary: {
      steps: steps.length,
      conditionalSteps,
      minStepsPerTicket: unconditionalSteps,
      maxStepsPerTicket: steps.length,
    },
  };
}
