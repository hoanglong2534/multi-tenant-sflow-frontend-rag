/**
 * Câu báo lỗi cho một trường mẫu đơn nhập sai: ưu tiên câu quản trị tự soạn cho trường đó; để trống thì dựng câu mặc định
 * theo loại lỗi và ngôn ngữ giao diện (số viết theo kiểu Việt Nam, ngày dạng `dd/MM/yyyy`).
 */
import type { TFunction } from 'i18next';

import { currentLanguage } from '@/lib/i18n/i18n';
import type { ValueError } from '@/lib/forms/fieldRules';
import type { FormFieldDefinition } from '@/types/form';
import { formatDate } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

/** Viết lại một tham số giới hạn cho dễ đọc: số có dấu phân cách, ngày dạng `dd/MM/yyyy`. */
function readableLimit(field: FormFieldDefinition, value: string | number): string {
  if (typeof value === 'number') return formatNumber(value, currentLanguage(), Number.isInteger(value) ? 0 : 2);
  return field.fieldType === 'DATE' ? formatDate(value) : value;
}

/** Câu báo lỗi hiện dưới ô của trường. */
export function fieldErrorText(field: FormFieldDefinition, error: ValueError, t: TFunction): string {
  const custom = field.validation.errorMessage?.trim();
  if (custom) return custom;
  const params: Record<string, string> = { label: field.fieldLabel };
  for (const [key, value] of Object.entries(error.params)) {
    params[key] = readableLimit(field, value);
  }
  return t(`common:fieldRule.${error.kind}`, params);
}
