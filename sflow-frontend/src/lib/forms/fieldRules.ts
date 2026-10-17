/**
 * Luật của trường mẫu đơn, viết thuần (không React) để giao diện và máy chủ giả lập cùng dùng một chỗ: kiểm một giá trị
 * người dùng nhập theo kiểu và ràng buộc của trường, kiểm cấu hình một trường ở trình dựng mẫu đơn, đọc giá trị điền sẵn.
 * Câu báo lỗi không nằm ở đây — hàm trả loại lỗi kèm tham số, nơi hiển thị tự chọn câu tuỳ biến hoặc câu mặc định.
 */
import type { FieldType } from '@/types/enums';
import type { FieldValidation, FieldValue, FormFieldDefinition, PickedFile } from '@/types/form';

/** Mã trường: bắt đầu bằng chữ thường, sau đó chữ thường, số hoặc `_`, dài 2–50 ký tự. */
export const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]{1,49}$/;
/** Độ dài nhãn tối đa. */
export const FIELD_LABEL_MAX = 200;
/** Số lựa chọn tối thiểu của trường chọn và hộp kiểm nhiều ô. */
export const MIN_OPTIONS = 2;
/** Độ dài một lựa chọn tối đa. */
export const OPTION_MAX = 100;
/** Tổng độ dài các lựa chọn tối đa (cột lưu chuỗi 1000 ký tự). */
export const OPTIONS_TOTAL_MAX = 1000;
/** Độ dài gợi ý trong ô tối đa. */
export const PLACEHOLDER_MAX = 255;
/** Độ dài chú thích dưới ô tối đa. */
export const HELP_TEXT_MAX = 500;
/** Độ dài giá trị điền sẵn tối đa. */
export const DEFAULT_VALUE_MAX = 255;
/** Độ dài biểu thức định dạng tối đa. */
export const PATTERN_MAX = 255;
/** Độ dài câu báo lỗi tuỳ biến tối đa. */
export const ERROR_MESSAGE_MAX = 255;
/** Độ dài tối đa đặt được cho ô chữ. */
export const LENGTH_LIMIT = 65_535;
/** Độ dài một đuôi tệp tối đa. */
export const EXTENSION_MAX = 10;
/** Tổng độ dài danh sách đuôi tệp tối đa. */
export const EXTENSIONS_TOTAL_MAX = 255;
/** Dung lượng mỗi tệp nhỏ nhất đặt được, MB. */
export const FILE_SIZE_MIN_MB = 1;
/** Dung lượng mỗi tệp lớn nhất đặt được, MB. */
export const FILE_SIZE_MAX_MB = 50;
/** Đuôi tệp: chữ thường và số. */
const EXTENSION_PATTERN = /^[a-z0-9]+$/;
const BYTES_PER_MB = 1024 * 1024;
/** Ngày dạng `yyyy-MM-dd`. */
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Loại lỗi khi kiểm một giá trị người dùng nhập. */
export type ValueErrorKind =
  | 'required'
  | 'minLength'
  | 'maxLength'
  | 'pattern'
  | 'notNumber'
  | 'minValue'
  | 'maxValue'
  | 'notDate'
  | 'option'
  | 'extension'
  | 'fileSize';

/** Một lỗi giá trị kèm tham số để dựng câu báo, ví dụ `{ kind: 'maxValue', params: { max: 60 } }`. */
export interface ValueError {
  /** Loại lỗi. */
  kind: ValueErrorKind;
  /** Tham số của câu báo mặc định (giới hạn, tên tệp…). */
  params: Record<string, string | number>;
}

/** Ô cấu hình của một trường mà trình dựng mẫu đơn kiểm. */
export type FieldProperty =
  | 'fieldKey'
  | 'fieldLabel'
  | 'placeholder'
  | 'helpText'
  | 'defaultValue'
  | 'options'
  | 'minLength'
  | 'maxLength'
  | 'minValue'
  | 'maxValue'
  | 'customPattern'
  | 'allowedExtensions'
  | 'maxSizeMb'
  | 'errorMessage';

/** Loại lỗi cấu hình: thiếu ô bắt buộc · sai dạng · quá dài · nhỏ lớn ngược nhau · ô không dùng được với kiểu này · trùng. */
export type DefinitionErrorKind = 'required' | 'invalid' | 'tooLong' | 'range' | 'notAllowed' | 'duplicate';

/** Một lỗi cấu hình trường. */
export interface DefinitionError {
  /** Ô bị lỗi. */
  property: FieldProperty;
  /** Loại lỗi. */
  kind: DefinitionErrorKind;
}

/** Kiểu có ràng buộc độ dài: chữ ngắn, chữ dài. */
export function hasLengthRules(type: FieldType): boolean {
  return type === 'TEXT' || type === 'TEXTAREA';
}

/** Kiểu có ràng buộc nhỏ nhất, lớn nhất: số, ngày. */
export function hasRangeRules(type: FieldType): boolean {
  return type === 'NUMBER' || type === 'DATE';
}

/** Kiểu có biểu thức định dạng: chỉ chữ ngắn. */
export function hasPatternRule(type: FieldType): boolean {
  return type === 'TEXT';
}

/** Kiểu có danh sách lựa chọn: chọn một, hộp kiểm. */
export function hasOptions(type: FieldType): boolean {
  return type === 'SELECT' || type === 'CHECKBOX';
}

/** `true` khi trường là hộp kiểm nhiều ô (có khai lựa chọn); hộp kiểm không lựa chọn là một ô có/không. */
export function isCheckboxGroup(field: Pick<FormFieldDefinition, 'fieldType' | 'options'>): boolean {
  return field.fieldType === 'CHECKBOX' && (field.options?.length ?? 0) > 0;
}

/** Đổi ngày `yyyy-MM-dd` thành số `yyyyMMdd`; `null` khi chuỗi không phải ngày có thật. */
export function dateToNumber(isoDate: string): number | null {
  const match = ISO_DATE_PATTERN.exec(isoDate.trim());
  if (!match) return null;
  const [, year = '', month = '', day = ''] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const isRealDate = parsed.getUTCFullYear() === Number(year) && parsed.getUTCMonth() === Number(month) - 1 && parsed.getUTCDate() === Number(day);
  return isRealDate ? Number(`${year}${month}${day}`) : null;
}

/** Đổi số `yyyyMMdd` thành ngày `yyyy-MM-dd`. */
export function numberToDate(value: number): string {
  const text = String(Math.trunc(value)).padStart(8, '0');
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
}

/** `true` khi chuỗi là biểu thức chính quy hợp lệ. */
export function isValidPattern(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    // Biểu thức sai cú pháp — coi là không hợp lệ, nơi gọi tự báo lỗi
    return false;
  }
}

/** Đuôi của tên tệp, chữ thường không dấu chấm; rỗng khi không có đuôi. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

/** `true` khi giá trị được coi là bỏ trống. */
export function isBlankValue(value: FieldValue): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'boolean') return value === false;
  return false;
}

/** Lỗi khi kiểm một ô chữ ngắn hoặc chữ dài. */
function checkText(text: string, rules: FieldValidation, type: FieldType): ValueError | null {
  if (rules.minLength !== null && text.length < rules.minLength) return { kind: 'minLength', params: { min: rules.minLength } };
  if (rules.maxLength !== null && text.length > rules.maxLength) return { kind: 'maxLength', params: { max: rules.maxLength } };
  const pattern = hasPatternRule(type) ? rules.customPattern : null;
  if (pattern && isValidPattern(pattern) && !new RegExp(pattern).test(text)) return { kind: 'pattern', params: {} };
  return null;
}

/** Lỗi khi kiểm một ô số. */
function checkNumber(value: FieldValue, rules: FieldValidation): ValueError | null {
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(number)) return { kind: 'notNumber', params: {} };
  if (rules.minValue !== null && number < rules.minValue) return { kind: 'minValue', params: { min: rules.minValue } };
  if (rules.maxValue !== null && number > rules.maxValue) return { kind: 'maxValue', params: { max: rules.maxValue } };
  return null;
}

/** Lỗi khi kiểm một ô ngày; giới hạn ghi trong tham số dạng `yyyy-MM-dd`. */
function checkDate(value: FieldValue, rules: FieldValidation): ValueError | null {
  const day = typeof value === 'string' ? dateToNumber(value) : null;
  if (day === null) return { kind: 'notDate', params: {} };
  if (rules.minValue !== null && day < rules.minValue) return { kind: 'minValue', params: { min: numberToDate(rules.minValue) } };
  if (rules.maxValue !== null && day > rules.maxValue) return { kind: 'maxValue', params: { max: numberToDate(rules.maxValue) } };
  return null;
}

/** Lỗi khi kiểm danh sách tệp: đuôi phải nằm trong danh sách cho phép, mỗi tệp không quá dung lượng. */
function checkFiles(files: PickedFile[], rules: FieldValidation): ValueError | null {
  const allowed = rules.allowedExtensions ?? [];
  for (const file of files) {
    if (allowed.length > 0 && !allowed.includes(extensionOf(file.name))) {
      return { kind: 'extension', params: { name: file.name, extensions: allowed.join(', ') } };
    }
    if (rules.maxSizeMb !== null && file.size > rules.maxSizeMb * BYTES_PER_MB) {
      return { kind: 'fileSize', params: { name: file.name, max: rules.maxSizeMb } };
    }
  }
  return null;
}

/** Lỗi khi kiểm trường chọn hoặc hộp kiểm nhiều ô: mọi giá trị phải thuộc danh sách lựa chọn. */
function checkChoices(chosen: string[], options: string[]): ValueError | null {
  const outside = chosen.find((item) => !options.includes(item));
  return outside === undefined ? null : { kind: 'option', params: { value: outside } };
}

/**
 * Kiểm một giá trị người dùng nhập theo kiểu và ràng buộc của trường.
 * @returns lỗi đầu tiên gặp, hoặc `null` khi hợp lệ. Bỏ trống ở trường không bắt buộc luôn hợp lệ.
 */
export function checkFieldValue(field: FormFieldDefinition, value: FieldValue): ValueError | null {
  const rules = field.validation;
  if (isBlankValue(value)) return rules.isRequired ? { kind: 'required', params: {} } : null;
  switch (field.fieldType) {
    case 'TEXT':
    case 'TEXTAREA':
      return checkText(String(value), rules, field.fieldType);
    case 'NUMBER':
      return checkNumber(value, rules);
    case 'DATE':
      return checkDate(value, rules);
    case 'SELECT':
      return checkChoices([String(value)], field.options ?? []);
    case 'CHECKBOX':
      return isCheckboxGroup(field) && Array.isArray(value) ? checkChoices(value as string[], field.options ?? []) : null;
    case 'FILE':
      return Array.isArray(value) ? checkFiles(value as PickedFile[], rules) : null;
  }
}

/**
 * Đọc giá trị điền sẵn (dạng chuỗi) thành giá trị đúng kiểu ô nhập: số cho trường số, có/không cho hộp kiểm một ô,
 * danh sách cho hộp kiểm nhiều ô (cách nhau dấu phẩy). Trường tệp không có giá trị điền sẵn.
 */
export function parseDefaultValue(field: FormFieldDefinition): FieldValue {
  const raw = field.defaultValue?.trim() ?? '';
  if (raw === '' || field.fieldType === 'FILE') return null;
  if (field.fieldType === 'NUMBER') {
    const number = Number(raw);
    return Number.isFinite(number) ? number : raw;
  }
  if (field.fieldType === 'CHECKBOX') {
    if (!isCheckboxGroup(field)) return raw === 'true';
    return raw.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return raw;
}

/** Kiểm danh sách lựa chọn: chọn một cần ít nhất 2; hộp kiểm được 0 (một ô) hoặc ít nhất 2; không rỗng, không trùng, không quá dài. */
function checkOptions(field: FormFieldDefinition): DefinitionError | null {
  const options = field.options ?? [];
  if (!hasOptions(field.fieldType)) return options.length > 0 ? { property: 'options', kind: 'notAllowed' } : null;
  const mayBeEmpty = field.fieldType === 'CHECKBOX' && options.length === 0;
  if (mayBeEmpty) return null;
  if (options.length < MIN_OPTIONS) return { property: 'options', kind: 'required' };
  const trimmed = options.map((option) => option.trim());
  if (trimmed.some((option) => option.length === 0 || option.length > OPTION_MAX)) return { property: 'options', kind: 'invalid' };
  if (new Set(trimmed).size !== trimmed.length) return { property: 'options', kind: 'duplicate' };
  if (trimmed.join(',').length > OPTIONS_TOTAL_MAX) return { property: 'options', kind: 'tooLong' };
  return null;
}

/** Kiểm cặp nhỏ nhất – lớn nhất: chỉ ở kiểu cho phép, không âm với độ dài, nhỏ ≤ lớn. */
function checkPair(
  errors: DefinitionError[],
  allowed: boolean,
  [minKey, maxKey]: ['minLength', 'maxLength'] | ['minValue', 'maxValue'],
  [min, max]: [number | null, number | null],
  isLength: boolean,
): void {
  if (!allowed) {
    if (min !== null) errors.push({ property: minKey, kind: 'notAllowed' });
    if (max !== null) errors.push({ property: maxKey, kind: 'notAllowed' });
    return;
  }
  const isBadLength = (value: number | null) => value !== null && (!Number.isInteger(value) || value < 0 || value > LENGTH_LIMIT);
  if (isLength && isBadLength(min)) errors.push({ property: minKey, kind: 'invalid' });
  if (isLength && isBadLength(max)) errors.push({ property: maxKey, kind: 'invalid' });
  if (min !== null && max !== null && min > max) errors.push({ property: maxKey, kind: 'range' });
}

/** Kiểm mốc ngày nhỏ nhất, lớn nhất phải là số `yyyyMMdd` của một ngày có thật. */
function checkDateBounds(errors: DefinitionError[], rules: FieldValidation): void {
  const isBad = (value: number | null) => value !== null && dateToNumber(numberToDate(value)) !== value;
  if (isBad(rules.minValue)) errors.push({ property: 'minValue', kind: 'invalid' });
  if (isBad(rules.maxValue)) errors.push({ property: 'maxValue', kind: 'invalid' });
}

/** Kiểm ràng buộc riêng của trường tệp: bắt buộc có đuôi cho phép và dung lượng 1–50 MB. */
function checkFileRules(errors: DefinitionError[], field: FormFieldDefinition): void {
  const { allowedExtensions, maxSizeMb } = field.validation;
  if (field.fieldType !== 'FILE') {
    if (allowedExtensions !== null && allowedExtensions.length > 0) errors.push({ property: 'allowedExtensions', kind: 'notAllowed' });
    if (maxSizeMb !== null) errors.push({ property: 'maxSizeMb', kind: 'notAllowed' });
    return;
  }
  const extensions = allowedExtensions ?? [];
  if (extensions.length === 0) errors.push({ property: 'allowedExtensions', kind: 'required' });
  else if (extensions.some((item) => !EXTENSION_PATTERN.test(item) || item.length > EXTENSION_MAX)) {
    errors.push({ property: 'allowedExtensions', kind: 'invalid' });
  } else if (extensions.join(',').length > EXTENSIONS_TOTAL_MAX) errors.push({ property: 'allowedExtensions', kind: 'tooLong' });
  const isSizeValid = maxSizeMb !== null && Number.isInteger(maxSizeMb) && maxSizeMb >= FILE_SIZE_MIN_MB && maxSizeMb <= FILE_SIZE_MAX_MB;
  if (!isSizeValid) errors.push({ property: 'maxSizeMb', kind: maxSizeMb === null ? 'required' : 'invalid' });
}

/** Kiểm độ dài các ô chữ tự do: gợi ý, chú thích, điền sẵn, câu lỗi, biểu thức. */
function checkTextLengths(errors: DefinitionError[], field: FormFieldDefinition): void {
  const limits: [FieldProperty, string | null, number][] = [
    ['placeholder', field.placeholder, PLACEHOLDER_MAX],
    ['helpText', field.helpText, HELP_TEXT_MAX],
    ['defaultValue', field.defaultValue, DEFAULT_VALUE_MAX],
    ['errorMessage', field.validation.errorMessage, ERROR_MESSAGE_MAX],
    ['customPattern', field.validation.customPattern, PATTERN_MAX],
  ];
  for (const [property, text, max] of limits) {
    if (text !== null && text.length > max) errors.push({ property, kind: 'tooLong' });
  }
}

/** Kiểm biểu thức định dạng: chỉ chữ ngắn có, phải biên dịch được. */
function checkPattern(errors: DefinitionError[], field: FormFieldDefinition): void {
  const pattern = field.validation.customPattern;
  if (pattern === null || pattern === '') return;
  if (!hasPatternRule(field.fieldType)) errors.push({ property: 'customPattern', kind: 'notAllowed' });
  else if (!isValidPattern(pattern)) errors.push({ property: 'customPattern', kind: 'invalid' });
}

/** Giá trị điền sẵn phải thoả chính ràng buộc của trường (không xét bắt buộc); trường tệp không có điền sẵn. */
function checkDefaultValue(errors: DefinitionError[], field: FormFieldDefinition): void {
  const raw = field.defaultValue?.trim() ?? '';
  if (raw === '') return;
  if (field.fieldType === 'FILE') {
    errors.push({ property: 'defaultValue', kind: 'notAllowed' });
    return;
  }
  const relaxed: FormFieldDefinition = { ...field, validation: { ...field.validation, isRequired: false } };
  const isSingleCheckboxValue = field.fieldType !== 'CHECKBOX' || isCheckboxGroup(field) || raw === 'true' || raw === 'false';
  if (!isSingleCheckboxValue || checkFieldValue(relaxed, parseDefaultValue(field)) !== null) {
    errors.push({ property: 'defaultValue', kind: 'invalid' });
  }
}

/**
 * Kiểm cấu hình một trường ở trình dựng mẫu đơn: mã, nhãn, lựa chọn, ràng buộc chỉ ở ô hợp kiểu, nhỏ ≤ lớn, biểu thức
 * hợp lệ, trường tệp có đuôi và dung lượng, giá trị điền sẵn thoả ràng buộc. Không kiểm trùng mã giữa các trường —
 * dùng `duplicateFieldKeys`.
 * @returns mọi lỗi tìm thấy; rỗng khi hợp lệ.
 */
export function checkFieldDefinition(field: FormFieldDefinition): DefinitionError[] {
  const errors: DefinitionError[] = [];
  if (!FIELD_KEY_PATTERN.test(field.fieldKey)) errors.push({ property: 'fieldKey', kind: field.fieldKey ? 'invalid' : 'required' });
  const label = field.fieldLabel.trim();
  if (label.length === 0) errors.push({ property: 'fieldLabel', kind: 'required' });
  else if (label.length > FIELD_LABEL_MAX) errors.push({ property: 'fieldLabel', kind: 'tooLong' });
  const optionError = checkOptions(field);
  if (optionError) errors.push(optionError);
  const rules = field.validation;
  checkPair(errors, hasLengthRules(field.fieldType), ['minLength', 'maxLength'], [rules.minLength, rules.maxLength], true);
  checkPair(errors, hasRangeRules(field.fieldType), ['minValue', 'maxValue'], [rules.minValue, rules.maxValue], false);
  if (field.fieldType === 'DATE') checkDateBounds(errors, rules);
  checkPattern(errors, field);
  checkFileRules(errors, field);
  checkTextLengths(errors, field);
  if (errors.length === 0) checkDefaultValue(errors, field);
  return errors;
}

/** Các mã trường xuất hiện nhiều hơn một lần trong danh sách. */
export function duplicateFieldKeys(fields: Pick<FormFieldDefinition, 'fieldKey'>[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { fieldKey } of fields) {
    if (seen.has(fieldKey)) duplicates.add(fieldKey);
    seen.add(fieldKey);
  }
  return duplicates;
}

/** Ràng buộc rỗng — trường không giới hạn gì; trường tệp mặc định nhận `pdf`, tối đa 5 MB. */
export function emptyValidation(type: FieldType): FieldValidation {
  const isFile = type === 'FILE';
  return {
    isRequired: false,
    minLength: null,
    maxLength: null,
    minValue: null,
    maxValue: null,
    customPattern: null,
    allowedExtensions: isFile ? ['pdf'] : null,
    maxSizeMb: isFile ? 5 : null,
    errorMessage: null,
  };
}
