/**
 * Trường dùng được trong điều kiện áp dụng bước của "máy chủ mock": lấy trường có mặt ở MỌI mẫu đơn đang gán quy trình
 * (giao của các danh sách trường), toán tử lọc theo kiểu trường, và kiểm một giá trị có hợp ràng buộc của trường không.
 */
import type { ConditionOperator, FieldType } from '@/types/enums';

import type { MockFormField, TenantDb } from '../model';

/** Toán tử dùng được theo kiểu trường. Số và ngày không có "có chứa"; hộp kiểm chỉ "bằng", "khác"; chữ không so lớn nhỏ. */
const OPERATORS_BY_TYPE: Record<FieldType, ConditionOperator[]> = {
  NUMBER: ['EQ', 'NE', 'GT', 'GTE', 'LT', 'LTE', 'IN'],
  DATE: ['EQ', 'NE', 'GT', 'GTE', 'LT', 'LTE'],
  TEXT: ['EQ', 'NE', 'CONTAINS', 'IN'],
  TEXTAREA: ['EQ', 'NE', 'CONTAINS'],
  SELECT: ['EQ', 'NE', 'IN'],
  CHECKBOX: ['EQ', 'NE'],
  // Trường tệp không so sánh được — không bao giờ có trong danh sách trường điều kiện
  FILE: [],
};

/** Một trường dùng được trong điều kiện, kèm ràng buộc để kiểm giá trị. */
export interface UsableField {
  /** Bản ghi trường lấy từ mẫu đơn đầu tiên đang gán quy trình. */
  field: MockFormField;
  /** Toán tử dùng được. */
  operators: ConditionOperator[];
}

/** Toán tử dùng được với một kiểu trường. */
export function operatorsFor(fieldType: FieldType): ConditionOperator[] {
  return OPERATORS_BY_TYPE[fieldType];
}

/** Các phiên bản mẫu đơn đang gán quy trình (bỏ phiên bản đã lưu trữ). */
export function formsOfWorkflow(db: TenantDb, workflowId: number) {
  return db.formTemplates.filter((form) => form.workflowId === workflowId && form.status !== 'ARCHIVED');
}

/**
 * Trường có mặt ở mọi mẫu đơn đang gán quy trình — cùng mã trường và cùng kiểu. Chưa mẫu đơn nào gán → rỗng.
 * Thứ tự theo mẫu đơn đầu tiên.
 */
export function usableFields(db: TenantDb, workflowId: number): UsableField[] {
  const forms = formsOfWorkflow(db, workflowId);
  const [firstForm, ...otherForms] = forms;
  if (!firstForm) return [];
  const fieldsOf = (formId: number) => db.formFields.filter((field) => field.formId === formId);
  const firstFields = fieldsOf(firstForm.id).sort((a, b) => a.orderIndex - b.orderIndex);
  return firstFields
    .filter((field) => field.fieldType !== 'FILE')
    .filter((field) =>
      otherForms.every((form) => fieldsOf(form.id).some((other) => other.fieldKey === field.fieldKey && other.fieldType === field.fieldType)),
    )
    .map((field) => ({ field, operators: operatorsFor(field.fieldType) }));
}

/** Kiểm một giá trị đơn lẻ theo kiểu và ràng buộc của trường. */
function isValidSingle(raw: string, field: MockFormField): boolean {
  const value = raw.trim();
  if (value === '') return false;
  const { rules } = field;
  if (field.fieldType === 'NUMBER') {
    const number = Number(value);
    if (Number.isNaN(number)) return false;
    if (rules.minValue !== null && number < rules.minValue) return false;
    if (rules.maxValue !== null && number > rules.maxValue) return false;
    return true;
  }
  if (field.fieldType === 'DATE') return !Number.isNaN(Date.parse(value));
  if (field.fieldType === 'SELECT') return (field.options ?? []).includes(value);
  if (field.fieldType === 'CHECKBOX') return value === 'true' || value === 'false';
  if (rules.maxLength !== null && value.length > rules.maxLength) return false;
  return true;
}

/**
 * Giá trị so sánh có hợp với trường không — ví dụ trường số ngày nghỉ khoảng 1–60 thì không nhận 100.
 * Toán tử "thuộc danh sách" kiểm từng giá trị cách nhau bằng dấu phẩy.
 */
export function isValidConditionValue(value: string, operator: ConditionOperator, field: MockFormField): boolean {
  if (operator === 'IN') {
    const items = value.split(',');
    return items.length > 0 && items.every((item) => isValidSingle(item, field));
  }
  if (operator === 'CONTAINS') return value.trim() !== '';
  return isValidSingle(value, field);
}
