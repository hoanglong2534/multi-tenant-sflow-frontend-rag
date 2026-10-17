/**
 * Kiểm mẫu đơn của "máy chủ mock": đối chiếu điều kiện của quy trình với trường của mẫu đơn (điều kiện nào trỏ tới trường
 * không có), tra điều kiện đang dùng một trường, năm điều kiện trước khi xuất bản và hạn mức số mẫu đơn xuất bản của gói.
 */
import type { FieldReference, FormQuota, MissingCondition, PublishCheck } from '@/features/form-template/types/form';

import type { MockFormTemplate, MockStepCondition, MockTenant, MockWorkflowStep, TenantDb } from '../model';
import { packageOf } from '../tenantContext';

import { fieldsOf, publishedFormCount, publishedVersionOf } from './formVersions';
import { stepsOf } from './workflowValidation';

/** Một điều kiện kèm bước chứa nó. */
interface StepConditionEntry {
  /** Bước chứa điều kiện. */
  step: MockWorkflowStep;
  /** Vế điều kiện. */
  condition: MockStepCondition;
}

/** Mọi điều kiện của một quy trình, theo thứ tự bước rồi thứ tự vế. */
function conditionsOfWorkflow(db: TenantDb, workflowId: number): StepConditionEntry[] {
  return stepsOf(db, workflowId).flatMap((step) =>
    db.stepConditions
      .filter((condition) => condition.stepId === step.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((condition) => ({ step, condition })),
  );
}

/** Rút vế điều kiện về phần trả cho giao diện. */
function conditionRef({ fieldKey, operator, value }: MockStepCondition) {
  return { fieldKey, operator, value };
}

/** Các điều kiện của quy trình trỏ tới trường không có trong danh sách mã trường cho trước. */
export function missingConditions(db: TenantDb, workflowId: number, fieldKeys: ReadonlySet<string>): MissingCondition[] {
  return conditionsOfWorkflow(db, workflowId)
    .filter(({ condition }) => !fieldKeys.has(condition.fieldKey))
    .map(({ step, condition }) => ({
      stepOrder: step.stepOrder,
      stepName: step.stepName,
      fieldKey: condition.fieldKey,
      condition: conditionRef(condition),
    }));
}

/** Mã các trường của một phiên bản mẫu đơn. */
export function fieldKeysOf(db: TenantDb, formId: number): Set<string> {
  return new Set(fieldsOf(db, formId).map((field) => field.fieldKey));
}

/** Điều kiện của một quy trình đang dùng một mã trường. */
export function referencesTo(db: TenantDb, workflowId: number | null, fieldKey: string): FieldReference[] {
  if (workflowId === null) return [];
  const workflow = db.workflows.find((candidate) => candidate.id === workflowId);
  if (!workflow) return [];
  return conditionsOfWorkflow(db, workflowId)
    .filter(({ condition }) => condition.fieldKey === fieldKey)
    .map(({ step, condition }) => ({
      workflowId,
      workflowName: workflow.workflowName,
      stepId: step.id,
      stepOrder: step.stepOrder,
      stepName: step.stepName,
      condition: conditionRef(condition),
    }));
}

/** Số mẫu đơn đang dùng so với hạn mức của gói. */
export function formQuotaOf(tenant: MockTenant, db: TenantDb): FormQuota {
  const pkg = packageOf(tenant);
  return { packageName: pkg.packageName, limit: pkg.maxFormTemplates, published: publishedFormCount(db) };
}

/**
 * `true` khi xuất bản phiên bản này sẽ vượt hạn mức. Mã đã có bản đang dùng thì xuất bản chỉ thay phiên bản — tổng số
 * không đổi nên không bị chặn.
 */
export function wouldExceedQuota(tenant: MockTenant, db: TenantDb, form: MockFormTemplate): boolean {
  const quota = formQuotaOf(tenant, db);
  const replacesPublished = publishedVersionOf(db, form.formCode) !== undefined;
  return quota.limit !== null && !replacesPublished && quota.published >= quota.limit;
}

/**
 * Năm điều kiện xuất bản: có ít nhất một trường · đã gán quy trình · quy trình đang dùng · mọi điều kiện của quy trình tìm
 * được trường · chưa vượt hạn mức. Không ghi gì.
 */
export function publishChecks(tenant: MockTenant, db: TenantDb, form: MockFormTemplate): PublishCheck[] {
  const fieldKeys = fieldKeysOf(db, form.id);
  const workflow = db.workflows.find((candidate) => candidate.id === form.workflowId);
  const missing = workflow ? missingConditions(db, workflow.id, fieldKeys) : [];
  const quota = formQuotaOf(tenant, db);
  const isQuotaOk = !wouldExceedQuota(tenant, db, form);
  // Chưa gán quy trình thì điều kiện 3, 4 không áp dụng — chỉ tính một mục thiếu là "chưa gán quy trình"
  const hasWorkflow = workflow !== undefined;
  return [
    { no: 1, passed: fieldKeys.size > 0, message: 'Mẫu đơn có ít nhất một trường' },
    { no: 2, passed: hasWorkflow, message: 'Đã gán quy trình áp dụng' },
    { no: 3, passed: !hasWorkflow || workflow.status === 'PUBLISHED', message: 'Quy trình đã gán đang được dùng' },
    { no: 4, passed: missing.length === 0, message: 'Mọi điều kiện của quy trình tìm được trường trong mẫu đơn', missing },
    { no: 5, passed: isQuotaOk, message: 'Chưa vượt hạn mức số mẫu đơn xuất bản của gói', quota },
  ];
}
