/**
 * Trường đang soạn trên trình dựng mẫu đơn: gắn thêm một khoá tạm phía trình duyệt (`uid`) để kéo thả và chọn trường kể cả
 * khi trường chưa lưu; tạo trường mới theo kiểu với mã không trùng; nhân bản trường; đổi lỗi ô của máy chủ
 * (`fields[2].maxValue`) về đúng trường.
 */
import { emptyValidation, type FieldProperty } from '@/lib/forms/fieldRules';
import type { FieldType } from '@/types/enums';
import type { FormFieldDefinition } from '@/types/form';
import { suggestFieldKey } from '@/utils/text/suggest';

/** Một trường đang soạn — định nghĩa trường kèm khoá tạm. */
export interface DraftField extends FormFieldDefinition {
  /** Khoá tạm phía trình duyệt, không gửi lên máy chủ. */
  uid: string;
}

/** Lỗi ô của từng trường đang soạn: khoá tạm → các ô sai. */
export type FieldErrorMap = Record<string, FieldProperty[]>;

/** Đếm để sinh khoá tạm không trùng trong một lần mở trang. */
let uidCounter = 0;

/** Sinh một khoá tạm mới. */
function nextUid(): string {
  uidCounter += 1;
  return `field-${uidCounter}`;
}

/** Gắn khoá tạm cho các trường máy chủ trả về. */
export function toDraftFields(fields: FormFieldDefinition[]): DraftField[] {
  return fields.map((field) => ({ ...field, uid: nextUid() }));
}

/** Bỏ khoá tạm trước khi gửi lên máy chủ. */
export function toDefinitions(fields: DraftField[]): FormFieldDefinition[] {
  return fields.map(({ uid: _uid, ...field }) => field);
}

/**
 * Mã không trùng với các mã đã có: thêm hậu tố số khi trùng, ví dụ `so_ngay` → `so_ngay_2`.
 * @param base mã gợi ý; rỗng thì dùng `truong`.
 */
export function uniqueFieldKey(base: string, existing: ReadonlySet<string>): string {
  const root = base || 'truong';
  if (!existing.has(root)) return root;
  let suffix = 2;
  while (existing.has(`${root}_${suffix}`)) suffix += 1;
  return `${root}_${suffix}`;
}

/** Trường mới theo kiểu vừa kéo vào: nhãn là tên kiểu, mã gợi ý từ nhãn và không trùng. */
export function newDraftField(type: FieldType, label: string, existing: ReadonlySet<string>): DraftField {
  return {
    uid: nextUid(),
    id: null,
    fieldKey: uniqueFieldKey(suggestFieldKey(label), existing),
    fieldLabel: label,
    fieldType: type,
    placeholder: null,
    helpText: null,
    defaultValue: null,
    // Danh sách chọn cần ít nhất hai lựa chọn — điền sẵn hai dòng để người dùng sửa
    options: type === 'SELECT' ? ['', ''] : null,
    validation: emptyValidation(type),
  };
}

/** Bản sao của một trường kèm toàn bộ ràng buộc; mã thêm hậu tố số cho khỏi trùng. */
export function duplicateDraftField(field: DraftField, existing: ReadonlySet<string>): DraftField {
  return {
    ...field,
    uid: nextUid(),
    id: null,
    fieldKey: uniqueFieldKey(field.fieldKey, existing),
    options: field.options ? [...field.options] : null,
    validation: { ...field.validation, allowedExtensions: field.validation.allowedExtensions ? [...field.validation.allowedExtensions] : null },
  };
}

/** Mã trường, dạng tập — để kiểm trùng. */
export function keysOf(fields: DraftField[], exceptUid?: string): Set<string> {
  return new Set(fields.filter((field) => field.uid !== exceptUid).map((field) => field.fieldKey));
}

/** Khoá lỗi của máy chủ dạng `fields[2].maxValue`. */
const SERVER_FIELD_KEY = /^fields\[(\d+)\]\.(\w+)$/;

/** Đổi danh sách khoá lỗi của máy chủ về lỗi theo khoá tạm của trường (theo vị trí trong mảng đã gửi). */
export function serverErrorsToMap(keys: string[], fields: DraftField[]): FieldErrorMap {
  const map: FieldErrorMap = {};
  for (const key of keys) {
    const match = SERVER_FIELD_KEY.exec(key);
    if (!match) continue;
    const field = fields[Number(match[1])];
    if (!field) continue;
    const property = match[2] as FieldProperty;
    map[field.uid] = [...(map[field.uid] ?? []), property];
  }
  return map;
}
