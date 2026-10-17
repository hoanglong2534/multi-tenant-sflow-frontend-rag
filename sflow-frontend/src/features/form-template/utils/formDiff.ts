/**
 * So hai phiên bản mẫu đơn trên trình duyệt: trường được thêm, bị xoá, và trường bị sửa kèm từng thuộc tính trước → sau
 * (nhãn, kiểu, thứ tự, gợi ý, chú thích, điền sẵn, lựa chọn, mọi ràng buộc). Trường khớp nhau theo mã trường.
 */
import type { FieldValidation, FormFieldDefinition } from '@/types/form';

/** Thuộc tính được so của một trường. */
export type DiffProperty =
  | 'fieldLabel'
  | 'fieldType'
  | 'order'
  | 'placeholder'
  | 'helpText'
  | 'defaultValue'
  | 'options'
  | keyof FieldValidation;

/** Giá trị một thuộc tính khi so — đã đổi về dạng so sánh được. */
export type DiffValue = string | number | boolean | null;

/** Một thuộc tính đổi giữa hai phiên bản. */
export interface PropertyChange {
  /** Thuộc tính. */
  property: DiffProperty;
  /** Giá trị ở phiên bản cũ. */
  before: DiffValue;
  /** Giá trị ở phiên bản mới. */
  after: DiffValue;
}

/** Một trường có ở cả hai phiên bản nhưng bị sửa. */
export interface ChangedField {
  /** Trường ở phiên bản mới. */
  field: FormFieldDefinition;
  /** Các thuộc tính đổi. */
  changes: PropertyChange[];
}

/** Kết quả so hai phiên bản. */
export interface FormDiff {
  /** Trường chỉ có ở phiên bản mới. */
  added: FormFieldDefinition[];
  /** Trường chỉ có ở phiên bản cũ. */
  removed: FormFieldDefinition[];
  /** Trường có ở cả hai nhưng khác nhau. */
  changed: ChangedField[];
}

/** Thứ tự các ràng buộc khi liệt kê thay đổi. */
const VALIDATION_KEYS: (keyof FieldValidation)[] = [
  'isRequired',
  'minLength',
  'maxLength',
  'minValue',
  'maxValue',
  'customPattern',
  'allowedExtensions',
  'maxSizeMb',
  'errorMessage',
];

/** Đổi danh sách thành chuỗi để so; `null` giữ nguyên. */
function joinList(list: string[] | null): string | null {
  return list && list.length > 0 ? list.join(', ') : null;
}

/** Các thuộc tính của một trường ở dạng so sánh được, theo thứ tự liệt kê. */
function comparable(field: FormFieldDefinition, order: number): [DiffProperty, DiffValue][] {
  const rules = field.validation;
  return [
    ['fieldLabel', field.fieldLabel],
    ['fieldType', field.fieldType],
    ['order', order],
    ['placeholder', field.placeholder],
    ['helpText', field.helpText],
    ['defaultValue', field.defaultValue],
    ['options', joinList(field.options)],
    ...VALIDATION_KEYS.map((key): [DiffProperty, DiffValue] => [key, key === 'allowedExtensions' ? joinList(rules.allowedExtensions) : (rules[key] as DiffValue)]),
  ];
}

/**
 * So hai phiên bản: `older` là phiên bản cũ, `newer` là phiên bản mới. Thứ tự chỉ so giữa các trường có ở cả hai bản — thêm
 * hoặc xoá một trường làm các trường sau dời chỗ nhưng không tính là "đổi thứ tự".
 */
export function diffForms(older: FormFieldDefinition[], newer: FormFieldDefinition[]): FormDiff {
  const olderKeys = new Set(older.map((field) => field.fieldKey));
  const newerKeys = new Set(newer.map((field) => field.fieldKey));
  const olderCommon = older.filter((field) => newerKeys.has(field.fieldKey));
  const newerCommon = newer.filter((field) => olderKeys.has(field.fieldKey));
  const changed: ChangedField[] = [];
  newerCommon.forEach((field, index) => {
    const previousIndex = olderCommon.findIndex((candidate) => candidate.fieldKey === field.fieldKey);
    const previous = olderCommon[previousIndex];
    if (!previous) return;
    const before = comparable(previous, previousIndex + 1);
    const after = comparable(field, index + 1);
    const changes = after
      .map(([property, value], position): PropertyChange => ({ property, before: before[position]?.[1] ?? null, after: value }))
      .filter((change) => change.before !== change.after);
    if (changes.length > 0) changed.push({ field, changes });
  });
  return {
    added: newer.filter((field) => !olderKeys.has(field.fieldKey)),
    removed: older.filter((field) => !newerKeys.has(field.fieldKey)),
    changed,
  };
}
