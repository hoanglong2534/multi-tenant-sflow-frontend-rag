/**
 * Trường dùng được trong điều kiện áp dụng bước của "máy chủ mock": lấy trường có mặt ở MỌI mẫu đơn đang gán quy trình
 * (giao của các danh sách trường), toán tử lọc theo kiểu trường, và kiểm một giá trị có hợp ràng buộc của trường không.
 * Trường tệp và hộp kiểm nhiều ô không so sánh được nên không bao giờ có trong danh sách.
 */
import { checkFieldValue, isCheckboxGroup } from '@/lib/forms/fieldRules';
import type { ConditionOperator, FieldType } from '@/types/enums';
import type { FormFieldDefinition } from '@/types/form';

import type { MockFormField, MockFormTemplate, TenantDb } from '../model';

import { fieldsOf, liveFormsOfWorkflow } from './formVersions';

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

/** Mẫu đơn đang gán quy trình — mỗi mã mẫu đơn một bản, không đếm trùng phiên bản cũ. */
export function formsOfWorkflow(db: TenantDb, workflowId: number): MockFormTemplate[] {
  return liveFormsOfWorkflow(db, workflowId);
}

/** `true` khi trường so sánh được trong điều kiện: không phải tệp, không phải hộp kiểm nhiều ô. */
export function isComparableField(field: Pick<MockFormField, 'fieldType' | 'options'>): boolean {
  return field.fieldType !== 'FILE' && !isCheckboxGroup(field);
}

/** Đổi bản ghi trường của mock thành định nghĩa trường dùng chung (ràng buộc đổi tên `rules` → `validation`). */
export function toFieldDefinition(field: MockFormField): FormFieldDefinition {
  return {
    id: field.id,
    fieldKey: field.fieldKey,
    fieldLabel: field.fieldLabel,
    fieldType: field.fieldType,
    placeholder: field.placeholder,
    helpText: field.helpText,
    defaultValue: field.defaultValue,
    options: field.options,
    validation: field.rules,
  };
}

/**
 * Trường có mặt ở mọi mẫu đơn đang gán quy trình — cùng mã trường và cùng kiểu. Chưa mẫu đơn nào gán → rỗng.
 * Thứ tự theo mẫu đơn đầu tiên.
 */
export function usableFields(db: TenantDb, workflowId: number): UsableField[] {
  const forms = formsOfWorkflow(db, workflowId);
  const [firstForm, ...otherForms] = forms;
  if (!firstForm) return [];
  const firstFields = fieldsOf(db, firstForm.id);
  return firstFields
    .filter(isComparableField)
    .filter((field) =>
      otherForms.every((form) => fieldsOf(db, form.id).some((other) => other.fieldKey === field.fieldKey && other.fieldType === field.fieldType)),
    )
    .map((field) => ({ field, operators: operatorsFor(field.fieldType) }));
}

/**
 * Kiểm một giá trị so sánh đơn lẻ theo kiểu và ràng buộc của trường (bỏ qua "bắt buộc"): số trong khoảng, ngày có thật,
 * lựa chọn thuộc danh sách, hộp kiểm một ô chỉ nhận `true`/`false`, chữ không quá dài.
 */
function isValidSingle(raw: string, field: MockFormField): boolean {
  const value = raw.trim();
  if (value === '') return false;
  if (field.fieldType === 'CHECKBOX') return value === 'true' || value === 'false';
  const definition = toFieldDefinition(field);
  // Giá trị so sánh không phải dữ liệu người dùng nhập — không áp độ dài tối thiểu và biểu thức định dạng
  const relaxed: FormFieldDefinition = {
    ...definition,
    validation: { ...definition.validation, isRequired: false, minLength: null, customPattern: null },
  };
  const typed = field.fieldType === 'NUMBER' ? Number(value) : value;
  return checkFieldValue(relaxed, typed) === null;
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
