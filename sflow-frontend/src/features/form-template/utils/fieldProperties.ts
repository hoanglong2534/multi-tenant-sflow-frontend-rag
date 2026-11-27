/**
 * Đổi qua lại giữa một trường mẫu đơn và giá trị của biểu mẫu thuộc tính trường: điền sẵn biểu mẫu từ trường, dựng lại
 * trường từ giá trị người dùng nhập.
 */
import type { Dayjs } from 'dayjs';

import { boundToDay } from '@/components/form-renderer/FieldControl';
import {
  dateToNumber,
  hasLengthRules,
  hasOptions,
  hasPatternRule,
  hasRangeRules,
  parseDefaultValue,
} from '@/lib/forms/fieldRules';
import type { FieldValue } from '@/types/form';
import { API_DATE_FORMAT } from '@/utils/format/dateTime';

import type { DraftField } from './fieldDraft';

/** Giá trị các ô của khối thuộc tính. Ngày nhỏ nhất, lớn nhất tách riêng vì ô chọn ngày giữ giá trị dạng ngày. */
export interface PropertyValues {
  /** Nhãn trường người điền đơn thấy. */
  fieldLabel: string;
  /** Mã trường — điều kiện quy trình tham chiếu tới mã này. */
  fieldKey: string;
  /** Chữ gợi ý mờ trong ô khi còn trống. */
  placeholder: string;
  /** Câu hướng dẫn dưới ô. */
  helpText: string;
  /** Giá trị điền sẵn. */
  defaultValue: FieldValue;
  /** Danh sách lựa chọn (trường chọn, hộp kiểm). */
  options: string[];
  /** Bắt buộc điền. */
  isRequired: boolean;
  /** Số ký tự tối thiểu; `null` = không giới hạn. */
  minLength: number | null;
  /** Số ký tự tối đa; `null` = không giới hạn. */
  maxLength: number | null;
  /** Giá trị số nhỏ nhất; `null` = không giới hạn. */
  minValue: number | null;
  /** Giá trị số lớn nhất; `null` = không giới hạn. */
  maxValue: number | null;
  /** Ngày sớm nhất được chọn; `null` = không giới hạn. */
  minDate: Dayjs | null;
  /** Ngày muộn nhất được chọn; `null` = không giới hạn. */
  maxDate: Dayjs | null;
  /** Biểu thức chính quy kiểm định dạng; trống = không kiểm. */
  customPattern: string;
  /** Các đuôi tệp được nhận (trường tệp). */
  allowedExtensions: string[];
  /** Dung lượng tệp tối đa, MB; `null` = mức chung của hệ thống. */
  maxSizeMb: number | null;
  /** Câu báo riêng khi giá trị sai định dạng; trống = câu chung. */
  errorMessage: string;
}

/** Giá trị ban đầu của các ô từ trường đang sửa. */
export function toValues(field: DraftField): PropertyValues {
  const rules = field.validation;
  const isDate = field.fieldType === 'DATE';
  return {
    fieldLabel: field.fieldLabel,
    fieldKey: field.fieldKey,
    placeholder: field.placeholder ?? '',
    helpText: field.helpText ?? '',
    defaultValue: parseDefaultValue(field),
    options: field.options ?? [],
    isRequired: rules.isRequired,
    minLength: rules.minLength,
    maxLength: rules.maxLength,
    minValue: isDate ? null : rules.minValue,
    maxValue: isDate ? null : rules.maxValue,
    minDate: isDate ? boundToDay(rules.minValue) : null,
    maxDate: isDate ? boundToDay(rules.maxValue) : null,
    customPattern: rules.customPattern ?? '',
    allowedExtensions: rules.allowedExtensions ?? [],
    maxSizeMb: rules.maxSizeMb,
    errorMessage: rules.errorMessage ?? '',
  };
}

/** Đổi giá trị điền sẵn đúng kiểu thành chuỗi lưu trong cấu hình; rỗng → `null`. */
function defaultValueText(value: FieldValue | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? 'true' : null;
  if (Array.isArray(value)) return value.length > 0 ? value.map(String).join(',') : null;
  const text = String(value).trim();
  return text === '' ? null : text;
}

/** Mốc ngày trên ô chọn ngày thành số `yyyyMMdd`; bỏ trống → `null`. */
function dayToBound(day: Dayjs | null | undefined): number | null {
  return day ? dateToNumber(day.format(API_DATE_FORMAT)) : null;
}

/** Dựng lại trường từ giá trị các ô — chỉ giữ ràng buộc hợp kiểu, ô rỗng thành `null`. */
export function buildField(base: DraftField, values: Partial<PropertyValues>): DraftField {
  const type = base.fieldType;
  const isDate = type === 'DATE';
  const options = (values.options ?? []).map((option) => option ?? '');
  const blank = (text: string | undefined) => (text?.trim() ? text.trim() : null);
  return {
    ...base,
    fieldLabel: values.fieldLabel?.trim() ?? '',
    fieldKey: values.fieldKey?.trim() ?? '',
    placeholder: blank(values.placeholder),
    helpText: blank(values.helpText),
    defaultValue: type === 'FILE' ? null : defaultValueText(values.defaultValue),
    options: hasOptions(type) && options.length > 0 ? options : null,
    validation: {
      isRequired: values.isRequired === true,
      minLength: hasLengthRules(type) ? (values.minLength ?? null) : null,
      maxLength: hasLengthRules(type) ? (values.maxLength ?? null) : null,
      minValue: hasRangeRules(type)
        ? isDate
          ? dayToBound(values.minDate)
          : (values.minValue ?? null)
        : null,
      maxValue: hasRangeRules(type)
        ? isDate
          ? dayToBound(values.maxDate)
          : (values.maxValue ?? null)
        : null,
      customPattern: hasPatternRule(type) ? blank(values.customPattern) : null,
      allowedExtensions:
        type === 'FILE'
          ? (values.allowedExtensions ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean)
          : null,
      maxSizeMb: type === 'FILE' ? (values.maxSizeMb ?? null) : null,
      errorMessage: blank(values.errorMessage),
    },
  };
}
