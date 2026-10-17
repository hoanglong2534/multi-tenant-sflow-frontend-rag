/**
 * Bộ điều hợp MOCK của quy trình — cùng hành vi máy chủ thật: quy trình không đánh phiên bản (sửa không ảnh hưởng đơn đang
 * chạy) · tối đa 7 bước nối tiếp, rẽ nhánh bằng điều kiện bỏ qua bước · phân công hai chiều, luật chọn đặt ở lời gọi riêng
 * và không có luật mặc định · phải còn ít nhất một bước luôn áp dụng · xuất bản chạy lại bảy mục kiểm, ghi nhật ký.
 * Phần đánh giá điều kiện, giải ứng viên, kiểm hợp lệ nằm ở engine/ để lúc gửi đơn dùng lại.
 */
import type { WorkflowApi } from '@/features/workflow/api/workflowApi';
import {
  MAX_CONDITIONS,
  MAX_STEPS,
  type AssignedForm,
  type StepCondition,
  type StepInput,
  type WorkflowDetail,
  type WorkflowRow,
  type WorkflowStep,
} from '@/features/workflow/types/workflow';
import type { PermissionCode } from '@/config/permissions';
import type { EndpointCode } from '@/lib/api/envelope';
import {
  APPROVER_TYPES,
  ASSIGNMENT_RULE_TYPES,
  STEP_TYPES,
  WORKFLOW_STATUSES,
  type FieldType,
  type WorkflowStatus,
} from '@/types/enums';

import { recordAudit } from './audit';
import { saveDb } from './db';
import { applyDelegations, mayResolveMany, resolveCandidates } from './engine/candidateResolver';
import { evaluateConditions } from './engine/conditionEvaluator';
import { formsOfWorkflow, isValidConditionValue, usableFields } from './engine/conditionFields';
import { runningTicketCountOfWorkflow } from './engine/ticketCounts';
import { hasConditions, stepsOf, validateWorkflow } from './engine/workflowValidation';
import { requirePermission } from './guard';
import type { MockStepCondition, MockUser, MockWorkflow, MockWorkflowStep, TenantDb } from './model';
import { delay, fail, today } from './mockServer';
import { matchesQuery, paginate } from './query';
import { isListed } from './rbac';
import { tenantSession } from './tenantContext';

const WORKFLOW_CODE_PATTERN = /^[A-Z0-9_-]{2,30}$/;
const STEP_CODE_PATTERN = /^[A-Z0-9_]{2,30}$/;
const WORKFLOW_NAME_MIN = 3;
const WORKFLOW_NAME_MAX = 200;
const STEP_NAME_MIN = 2;
const STEP_NAME_MAX = 150;
const DESCRIPTION_MAX = 500;
const RANK_MIN = 1;
const RANK_MAX = 99;
const SLA_MAX_HOURS = 8760;
const VALUE_MAX = 255;
/** Trạng thái lấy khi không truyền bộ lọc: nháp và đang dùng. */
const DEFAULT_STATUSES: WorkflowStatus[] = ['DRAFT', 'PUBLISHED'];
/** Tên trạng thái quy trình trong câu báo "đang ở trạng thái …". */
const STATUS_LABELS: Record<WorkflowStatus, string> = { DRAFT: 'Nháp', PUBLISHED: 'Đang dùng', ARCHIVED: 'Lưu trữ' };

/** Một ô sai của biểu mẫu. */
type FieldError = { key: string; message: string };

/** Báo lỗi các ô của biểu mẫu → 400. */
function failFields(endpoint: EndpointCode, keys: string[]): never {
  fail(endpoint, 400, 'MSG-58', { params: { n: keys.length }, fields: keys.map((key): FieldError => ({ key, message: '' })) });
}

/** Tìm quy trình; không có → 404. */
function findWorkflow(endpoint: EndpointCode, db: TenantDb, id: number): MockWorkflow {
  const workflow = db.workflows.find((candidate) => candidate.id === id);
  if (!workflow) fail(endpoint, 404, 'MSG-32');
  return workflow;
}

/** Tìm bước của một quy trình; không có → 404. */
function findStep(endpoint: EndpointCode, db: TenantDb, workflowId: number, stepId: number): MockWorkflowStep {
  const step = db.workflowSteps.find((candidate) => candidate.id === stepId && candidate.workflowId === workflowId);
  if (!step) fail(endpoint, 404, 'MSG-32');
  return step;
}

/** Quy trình không ở trạng thái cần → 409 "đang ở trạng thái …". */
function failWrongStatus(endpoint: EndpointCode, workflow: MockWorkflow): never {
  fail(endpoint, 409, 'MSG-34', { params: { doiTuong: 'Quy trình', ten: workflow.workflowName, trangThai: STATUS_LABELS[workflow.status] } });
}

/** Ghi mốc sửa gần nhất của quy trình. */
function touch(workflow: MockWorkflow): void {
  workflow.updatedAt = new Date().toISOString();
}

/** Người còn làm việc: đang hoạt động, chưa bị xoá. */
function isWorkingUser(db: TenantDb, userId: number | null): boolean {
  return db.users.some((user) => user.id === userId && isListed(user) && user.status === 'ACTIVE');
}

/** Tham chiếu tên của một người; `null` khi không có. */
function personRef(db: TenantDb, userId: number | null) {
  const user = db.users.find((candidate) => candidate.id === userId);
  return user ? { id: user.id, name: user.fullName } : null;
}

/** Điều kiện của một bước, theo thứ tự đánh giá. */
function conditionsOf(db: TenantDb, stepId: number): MockStepCondition[] {
  return db.stepConditions.filter((condition) => condition.stepId === stepId).sort((a, b) => a.orderIndex - b.orderIndex);
}

/** Đổi bản ghi bước thành dữ liệu trả về, kèm tên người, vai trò, bộ phận và điều kiện. */
function toStep(db: TenantDb, step: MockWorkflowStep): WorkflowStep {
  const role = db.roles.find((candidate) => candidate.id === step.approverRoleId);
  const department = db.departments.find((candidate) => candidate.id === step.handlingDepartmentId);
  return {
    id: step.id,
    stepOrder: step.stepOrder,
    stepCode: step.stepCode,
    stepName: step.stepName,
    stepType: step.stepType,
    approverType: step.approverType,
    approverRankLevel: step.approverRankLevel,
    approverUser: personRef(db, step.approverUserId),
    approverRole: role ? { id: role.id, name: role.name } : null,
    handlingDepartment: department ? { id: department.id, name: department.name } : null,
    assignmentRuleType: step.assignmentRuleType,
    fallbackUser: personRef(db, step.fallbackUserId),
    slaHours: step.slaHours,
    conditions: conditionsOf(db, step.id).map(({ fieldKey, operator, value, logicOperator }) => ({ fieldKey, operator, value, logicOperator })),
  };
}

/** Đổi bản ghi quy trình thành dữ liệu của trang các bước. */
function toDetail(db: TenantDb, workflow: MockWorkflow): WorkflowDetail {
  return {
    id: workflow.id,
    workflowCode: workflow.workflowCode,
    workflowName: workflow.workflowName,
    description: workflow.description,
    status: workflow.status,
    formCount: formsOfWorkflow(db, workflow.id).length,
    runningTicketCount: runningTicketCountOfWorkflow(db, workflow.id),
    steps: stepsOf(db, workflow.id).map((step) => toStep(db, step)),
  };
}

/** Đổi bản ghi quy trình thành dòng của bảng quy trình. */
function toRow(db: TenantDb, workflow: MockWorkflow): WorkflowRow {
  return {
    id: workflow.id,
    workflowCode: workflow.workflowCode,
    workflowName: workflow.workflowName,
    description: workflow.description,
    status: workflow.status,
    stepCount: stepsOf(db, workflow.id).length,
    formCount: formsOfWorkflow(db, workflow.id).length,
    createdBy: personRef(db, workflow.createdBy),
    createdAt: workflow.createdAt,
  };
}

/** Kiểm tên, mô tả quy trình; trả bản đã cắt khoảng trắng. */
function cleanNameAndDescription(endpoint: EndpointCode, name: string | undefined, description: string | null | undefined) {
  const workflowName = name?.trim() ?? '';
  const cleanDescription = description?.trim() || null;
  const errors: string[] = [];
  if (workflowName.length < WORKFLOW_NAME_MIN || workflowName.length > WORKFLOW_NAME_MAX) errors.push('workflowName');
  if (cleanDescription && cleanDescription.length > DESCRIPTION_MAX) errors.push('description');
  if (errors.length > 0) failFields(endpoint, errors);
  return { workflowName, description: cleanDescription };
}

/** Kiểm mã quy trình mới: đúng dạng và chưa ai dùng. */
function assertNewWorkflowCode(endpoint: EndpointCode, db: TenantDb, code: string | undefined): string {
  const workflowCode = code?.trim() ?? '';
  if (!WORKFLOW_CODE_PATTERN.test(workflowCode)) failFields(endpoint, ['workflowCode']);
  if (db.workflows.some((workflow) => workflow.workflowCode === workflowCode)) {
    fail(endpoint, 400, 'MSG-61', { params: { giaTri: workflowCode }, fields: [{ key: 'workflowCode', message: '' }] });
  }
  return workflowCode;
}

/** Thêm một quy trình nháp mới và trả về bản ghi. */
function insertWorkflow(db: TenantDb, user: MockUser, code: string, name: string, description: string | null): MockWorkflow {
  const now = new Date().toISOString();
  db.seq.workflow += 1;
  const workflow: MockWorkflow = {
    id: db.seq.workflow,
    workflowCode: code,
    workflowName: name,
    description,
    status: 'DRAFT',
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  db.workflows.push(workflow);
  return workflow;
}

/**
 * Kiểm thân một bước và trả bản đã chuẩn hoá: chỉ giữ ô đi kèm đúng cách xác định người xử lý, bỏ ô thừa.
 * Thiếu người cụ thể → 400 riêng "phải chọn người"; các ô sai khác gom một lần.
 */
function cleanStepInput(endpoint: EndpointCode, db: TenantDb, input: StepInput) {
  const stepName = input.stepName?.trim() ?? '';
  const errors: string[] = [];
  if (stepName.length < STEP_NAME_MIN || stepName.length > STEP_NAME_MAX) errors.push('stepName');
  if (!STEP_TYPES.includes(input.stepType)) errors.push('stepType');
  if (!APPROVER_TYPES.includes(input.approverType)) errors.push('approverType');
  const rank = input.approverRankLevel ?? 0;
  const isRankValid = Number.isInteger(rank) && rank >= RANK_MIN && rank <= RANK_MAX;
  if (input.approverType === 'RANK_THRESHOLD' && !isRankValid) errors.push('approverRankLevel');
  if (input.approverType === 'SPECIFIC_ROLE' && !db.roles.some((role) => role.id === input.approverRoleId)) errors.push('approverRoleId');
  const departmentExists = db.departments.some((department) => department.id === input.handlingDepartmentId);
  if (input.approverType === 'DEPARTMENT_POOL' && !departmentExists) errors.push('handlingDepartmentId');
  if (input.fallbackUserId !== null && !isWorkingUser(db, input.fallbackUserId)) errors.push('fallbackUserId');
  const isSlaValid = input.slaHours === null || (Number.isInteger(input.slaHours) && input.slaHours >= 1 && input.slaHours <= SLA_MAX_HOURS);
  if (!isSlaValid) errors.push('slaHours');
  if (errors.length > 0) failFields(endpoint, errors);

  if (input.approverType === 'SPECIFIC_USER' && !isWorkingUser(db, input.approverUserId)) {
    fail(endpoint, 400, 'MSG-94', { fields: [{ key: 'approverUserId', message: '' }] });
  }
  return {
    stepName,
    stepType: input.stepType,
    approverType: input.approverType,
    approverRankLevel: input.approverType === 'RANK_THRESHOLD' ? input.approverRankLevel : null,
    approverUserId: input.approverType === 'SPECIFIC_USER' ? input.approverUserId : null,
    approverRoleId: input.approverType === 'SPECIFIC_ROLE' ? input.approverRoleId : null,
    handlingDepartmentId: input.approverType === 'DEPARTMENT_POOL' ? input.handlingDepartmentId : null,
    fallbackUserId: input.fallbackUserId,
    slaHours: input.slaHours,
  };
}

/** Đánh lại thứ tự 1 → n cho các bước theo thứ tự đang có. */
function renumber(steps: MockWorkflowStep[]): void {
  steps.forEach((step, index) => {
    step.stepOrder = index + 1;
  });
}

/** `true` khi mọi bước khác của quy trình (trừ `stepId`) đều có điều kiện — tức bước này là bước luôn áp dụng cuối cùng. */
function othersAllConditional(db: TenantDb, workflowId: number, stepId: number): boolean {
  return stepsOf(db, workflowId)
    .filter((step) => step.id !== stepId)
    .every((step) => hasConditions(db, step.id));
}

/** Kiểu của từng trường dùng được trong điều kiện, tra theo mã trường. */
function fieldTypeLookup(db: TenantDb, workflowId: number): (fieldKey: string) => FieldType {
  const types = new Map(usableFields(db, workflowId).map(({ field }) => [field.fieldKey, field.fieldType]));
  return (fieldKey) => types.get(fieldKey) ?? 'TEXT';
}

/**
 * Kiểm dãy điều kiện gửi lên: tối đa 10 vế, trường thuộc danh sách dùng được, toán tử hợp kiểu, giá trị hợp ràng buộc của
 * trường. Ô sai báo đúng dòng, ví dụ `conditions[2].value`. Trả dãy đã chuẩn hoá (vế đầu không có cách nối).
 */
function cleanConditions(endpoint: EndpointCode, db: TenantDb, workflowId: number, conditions: StepCondition[]): StepCondition[] {
  if (conditions.length > MAX_CONDITIONS) failFields(endpoint, ['conditions']);
  const usable = new Map(usableFields(db, workflowId).map((entry) => [entry.field.fieldKey, entry]));
  const errors: string[] = [];
  const cleaned = conditions.map((condition, index): StepCondition => {
    const entry = usable.get(condition.fieldKey);
    const value = condition.value?.trim() ?? '';
    if (!entry) {
      errors.push(`conditions[${index}].fieldKey`);
    } else if (!entry.operators.includes(condition.operator)) {
      errors.push(`conditions[${index}].operator`);
    } else if (value.length > VALUE_MAX || !isValidConditionValue(value, condition.operator, entry.field)) {
      errors.push(`conditions[${index}].value`);
    }
    const logicOperator = index === 0 ? null : (condition.logicOperator ?? 'AND');
    return { fieldKey: condition.fieldKey, operator: condition.operator, value, logicOperator };
  });
  if (errors.length > 0) failFields(endpoint, errors);
  return cleaned;
}

/** Chép các bước, điều kiện, luật chọn của quy trình nguồn sang quy trình đích; không chép con trỏ xoay vòng. */
function copySteps(db: TenantDb, sourceId: number, targetId: number): void {
  for (const step of stepsOf(db, sourceId)) {
    db.seq.workflowStep += 1;
    const copyId = db.seq.workflowStep;
    db.workflowSteps.push({ ...step, id: copyId, workflowId: targetId, lastAssignedUserId: null });
    for (const condition of conditionsOf(db, step.id)) {
      db.seq.condition += 1;
      db.stepConditions.push({ ...condition, id: db.seq.condition, stepId: copyId });
    }
  }
}

/** Đọc phiên của lời gọi và kiểm quyền — mọi điểm cuối quy trình mở đầu bằng hàm này. */
function session(endpoint: EndpointCode, ...anyOf: PermissionCode[]) {
  const context = tenantSession(endpoint);
  requirePermission(endpoint, context.db, context.user, ...anyOf);
  return context;
}

/** Bộ điều hợp mock của cổng quy trình. */
export const workflowMockApi: WorkflowApi = {
  async listWorkflows({ status, q, ...page }) {
    await delay();
    const { db } = session('EP-07-01', 'WORKFLOW_VIEW', 'FORM_CREATE', 'FORM_EDIT');
    const statuses = status?.length ? status : DEFAULT_STATUSES;
    if (!statuses.every((value) => WORKFLOW_STATUSES.includes(value))) failFields('EP-07-01', ['status']);
    // Mặc định: đang dùng lên trước, rồi quy trình được nhiều mẫu đơn dùng hơn, rồi theo tên
    const rows = db.workflows
      .filter((workflow) => statuses.includes(workflow.status))
      .filter((workflow) => matchesQuery(q, workflow.workflowCode, workflow.workflowName))
      .map((workflow) => toRow(db, workflow))
      .sort((a, b) => {
        const publishedFirst = Number(b.status === 'PUBLISHED') - Number(a.status === 'PUBLISHED');
        if (publishedFirst !== 0) return publishedFirst;
        if (a.formCount !== b.formCount) return b.formCount - a.formCount;
        return a.workflowName.localeCompare(b.workflowName, 'vi');
      });
    const sortGetters = { workflowCode: (row: WorkflowRow) => row.workflowCode, createdAt: (row: WorkflowRow) => row.createdAt };
    return paginate('EP-07-01', rows, page, sortGetters, null);
  },

  async getWorkflow(id) {
    await delay();
    const { db } = session('EP-07-02', 'WORKFLOW_VIEW');
    return toDetail(db, findWorkflow('EP-07-02', db, id));
  },

  async createWorkflow(input) {
    await delay();
    const { db, user } = session('EP-07-03', 'WORKFLOW_EDIT');
    const clean = cleanNameAndDescription('EP-07-03', input.workflowName, input.description);
    const code = assertNewWorkflowCode('EP-07-03', db, input.workflowCode);
    const workflow = insertWorkflow(db, user, code, clean.workflowName, clean.description);
    saveDb();
    return toDetail(db, workflow);
  },

  async updateWorkflow(id, input) {
    await delay();
    const { db } = session('EP-07-04', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-04', db, id);
    const clean = cleanNameAndDescription('EP-07-04', input.workflowName, input.description);
    workflow.workflowName = clean.workflowName;
    workflow.description = clean.description;
    touch(workflow);
    saveDb();
    return toDetail(db, workflow);
  },

  async deleteWorkflow(id) {
    await delay();
    const { db } = session('EP-07-05', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-05', db, id);
    if (workflow.status !== 'DRAFT') failWrongStatus('EP-07-05', workflow);
    // Mọi phiên bản (kể cả bản đã lưu trữ) đều giữ khoá tới quy trình — còn phiên bản nào trỏ tới là không xoá được
    const forms = db.formTemplates.filter((form) => form.workflowId === workflow.id);
    if (forms.length > 0) {
      const names = [...new Set(forms.map((form) => form.formName))];
      fail('EP-07-05', 422, 'MSG-89', { params: { ten: workflow.workflowName, n: names.length, danhSach: names.join(', ') } });
    }
    const stepIds = stepsOf(db, workflow.id).map((step) => step.id);
    db.stepConditions = db.stepConditions.filter((condition) => !stepIds.includes(condition.stepId));
    db.workflowSteps = db.workflowSteps.filter((step) => step.workflowId !== workflow.id);
    db.workflows = db.workflows.filter((candidate) => candidate.id !== workflow.id);
    saveDb();
  },

  async duplicateWorkflow(id, input) {
    await delay();
    const { db, user } = session('EP-07-06', 'WORKFLOW_EDIT');
    const source = findWorkflow('EP-07-06', db, id);
    const clean = cleanNameAndDescription('EP-07-06', input.workflowName, source.description);
    const code = assertNewWorkflowCode('EP-07-06', db, input.workflowCode);
    const copy = insertWorkflow(db, user, code, clean.workflowName, clean.description);
    copySteps(db, source.id, copy.id);
    saveDb();
    return toDetail(db, copy);
  },

  async archiveWorkflow(id) {
    await delay();
    const { db } = session('EP-07-07', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-07', db, id);
    if (workflow.status !== 'PUBLISHED') failWrongStatus('EP-07-07', workflow);
    workflow.status = 'ARCHIVED';
    touch(workflow);
    saveDb();
    return toDetail(db, workflow);
  },

  async listAssignedForms(id) {
    await delay();
    const { db } = session('EP-07-08', 'WORKFLOW_VIEW', 'FORM_VIEW');
    findWorkflow('EP-07-08', db, id);
    return formsOfWorkflow(db, id).map(
      (form): AssignedForm => ({ formId: form.id, formCode: form.formCode, formName: form.formName, status: form.status, version: form.version }),
    );
  },

  async validateWorkflow(id) {
    await delay();
    const { db } = session('EP-07-09', 'WORKFLOW_EDIT', 'WORKFLOW_PUBLISH');
    findWorkflow('EP-07-09', db, id);
    return validateWorkflow(db, id);
  },

  async publishWorkflow(id) {
    await delay();
    const { db, user } = session('EP-07-10', 'WORKFLOW_PUBLISH');
    const workflow = findWorkflow('EP-07-10', db, id);
    if (workflow.status !== 'DRAFT') failWrongStatus('EP-07-10', workflow);
    // Kiểm lại ở máy chủ — không tin kết quả hộp kiểm vì quy trình có thể bị sửa sau lần kiểm đó
    const result = validateWorkflow(db, id);
    const failed = result.checks.filter((check) => !check.passed);
    if (failed.length > 0) {
      fail('EP-07-10', 422, 'MSG-113', {
        params: { doiTuong: 'Quy trình', thaoTac: 'xuất bản', n: failed.length },
        fields: failed.map((check) => ({ key: `check-${check.no}`, message: '' })),
      });
    }
    workflow.status = 'PUBLISHED';
    touch(workflow);
    recordAudit(db, {
      actorUserId: user.id,
      action: 'WORKFLOW_CHANGE',
      target: { type: 'WORKFLOW', id: String(workflow.id), label: workflow.workflowName },
      detail: `Xuất bản quy trình ${workflow.workflowCode} · ${result.summary.steps} bước`,
    });
    saveDb();
    return toDetail(db, workflow);
  },

  async createStep(workflowId, input) {
    await delay();
    const { db } = session('EP-07-12', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-12', db, workflowId);
    const steps = stepsOf(db, workflowId);
    if (steps.length >= MAX_STEPS) fail('EP-07-12', 422, 'MSG-90');
    const stepCode = input.stepCode?.trim() ?? '';
    if (!STEP_CODE_PATTERN.test(stepCode)) failFields('EP-07-12', ['stepCode']);
    const clean = cleanStepInput('EP-07-12', db, input);
    if (steps.some((step) => step.stepCode === stepCode)) {
      fail('EP-07-12', 400, 'MSG-61', { params: { giaTri: stepCode }, fields: [{ key: 'stepCode', message: '' }] });
    }
    db.seq.workflowStep += 1;
    const step: MockWorkflowStep = {
      id: db.seq.workflowStep,
      workflowId,
      stepOrder: steps.length + 1,
      stepCode,
      ...clean,
      assignmentRuleType: null,
      lastAssignedUserId: null,
    };
    db.workflowSteps.push(step);
    touch(workflow);
    saveDb();
    return toStep(db, step);
  },

  async updateStep(workflowId, stepId, input) {
    await delay();
    const { db } = session('EP-07-13', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-13', db, workflowId);
    const step = findStep('EP-07-13', db, workflowId, stepId);
    // Mã bước gửi lên bị bỏ qua — mã không sửa sau khi lưu. Luật chọn giữ nguyên dù đổi sang cách luôn ra một người.
    Object.assign(step, cleanStepInput('EP-07-13', db, input));
    touch(workflow);
    saveDb();
    return toStep(db, step);
  },

  async deleteStep(workflowId, stepId) {
    await delay();
    const { db } = session('EP-07-14', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-14', db, workflowId);
    const step = findStep('EP-07-14', db, workflowId, stepId);
    const hasOtherSteps = stepsOf(db, workflowId).length > 1;
    const isLastUnconditional = !hasConditions(db, step.id) && othersAllConditional(db, workflowId, step.id);
    if (hasOtherSteps && isLastUnconditional) fail('EP-07-14', 422, 'MSG-91');
    db.stepConditions = db.stepConditions.filter((condition) => condition.stepId !== step.id);
    db.workflowSteps = db.workflowSteps.filter((candidate) => candidate.id !== step.id);
    renumber(stepsOf(db, workflowId));
    touch(workflow);
    saveDb();
  },

  async reorderSteps(workflowId, orderedStepIds) {
    await delay();
    const { db } = session('EP-07-15', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-15', db, workflowId);
    const steps = stepsOf(db, workflowId);
    const isSameSet =
      orderedStepIds.length === steps.length &&
      new Set(orderedStepIds).size === steps.length &&
      steps.every((step) => orderedStepIds.includes(step.id));
    if (!isSameSet) failFields('EP-07-15', ['orderedStepIds']);
    const reordered = orderedStepIds.map((id) => steps.find((step) => step.id === id)).filter((step) => step !== undefined);
    renumber(reordered);
    touch(workflow);
    saveDb();
    return reordered.map((step) => toStep(db, step));
  },

  async setAssignmentRule(workflowId, stepId, rule) {
    await delay();
    const { db } = session('EP-07-16', 'ASSIGNMENT_RULE_EDIT');
    const workflow = findWorkflow('EP-07-16', db, workflowId);
    const step = findStep('EP-07-16', db, workflowId, stepId);
    if (rule !== null && !ASSIGNMENT_RULE_TYPES.includes(rule)) failFields('EP-07-16', ['assignmentRuleType']);
    if (rule === null && mayResolveMany(step.approverType)) {
      fail('EP-07-16', 422, 'MSG-93', { params: { tenBuoc: step.stepName }, fields: [{ key: 'assignmentRuleType', message: '' }] });
    }
    step.assignmentRuleType = rule;
    touch(workflow);
    saveDb();
    return toStep(db, step);
  },

  async previewCandidates(workflowId, input) {
    await delay();
    const { db } = session('EP-07-17', 'WORKFLOW_EDIT');
    findWorkflow('EP-07-17', db, workflowId);
    const requester = db.users.find((user) => user.id === input.sampleRequesterId) ?? null;
    const resolved = applyDelegations(db, resolveCandidates(db, input, requester), today());
    const candidates = resolved.candidates.map((user) => ({
      userId: user.id,
      fullName: user.fullName,
      departmentName: db.departments.find((department) => department.id === user.departmentId)?.name ?? null,
      positionName: db.positions.find((position) => position.id === user.positionId)?.name ?? null,
    }));
    return { candidates, multiple: candidates.length > 1, delegationsApplied: resolved.delegationsApplied };
  },

  async listConditionFields(workflowId) {
    await delay();
    const { db } = session('EP-07-18', 'WORKFLOW_EDIT');
    findWorkflow('EP-07-18', db, workflowId);
    return usableFields(db, workflowId).map(({ field, operators }) => ({
      fieldKey: field.fieldKey,
      fieldLabel: field.fieldLabel,
      fieldType: field.fieldType,
      options: field.options ?? [],
      operators,
    }));
  },

  async saveConditions(workflowId, stepId, conditions) {
    await delay();
    const { db } = session('EP-07-19', 'WORKFLOW_EDIT');
    const workflow = findWorkflow('EP-07-19', db, workflowId);
    const step = findStep('EP-07-19', db, workflowId, stepId);
    const cleaned = cleanConditions('EP-07-19', db, workflowId, conditions);
    // Gắn điều kiện vào bước luôn áp dụng cuối cùng thì mọi bước đều có điều kiện — có đơn sẽ không sinh được bước nào
    if (cleaned.length > 0 && othersAllConditional(db, workflowId, step.id)) fail('EP-07-19', 422, 'MSG-91');
    db.stepConditions = db.stepConditions.filter((condition) => condition.stepId !== step.id);
    cleaned.forEach((condition, index) => {
      db.seq.condition += 1;
      db.stepConditions.push({ ...condition, id: db.seq.condition, stepId: step.id, orderIndex: index + 1 });
    });
    touch(workflow);
    saveDb();
    return toStep(db, step);
  },

  async evaluateConditions(workflowId, stepId, input) {
    await delay();
    const { db } = session('EP-07-20', 'WORKFLOW_EDIT');
    findWorkflow('EP-07-20', db, workflowId);
    findStep('EP-07-20', db, workflowId, stepId);
    const conditions = cleanConditions('EP-07-20', db, workflowId, input.conditions);
    // Giá trị thử phải hợp ràng buộc của trường như giá trị người gửi điền thật
    const usable = new Map(usableFields(db, workflowId).map(({ field }) => [field.fieldKey, field]));
    const badValues = Object.entries(input.values)
      .filter(([fieldKey, value]) => {
        const field = usable.get(fieldKey);
        return field !== undefined && value.trim() !== '' && !isValidConditionValue(value, 'EQ', field);
      })
      .map(([fieldKey]) => `values.${fieldKey}`);
    if (badValues.length > 0) failFields('EP-07-20', badValues);
    return evaluateConditions(conditions, input.values, fieldTypeLookup(db, workflowId));
  },
};
