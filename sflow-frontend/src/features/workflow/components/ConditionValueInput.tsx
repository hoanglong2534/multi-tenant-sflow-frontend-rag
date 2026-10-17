/**
 * Ô nhập giá trị của một điều kiện, đổi kiểu theo kiểu trường: số → ô số, ngày → chọn ngày, trường chọn → danh sách đúng các
 * lựa chọn của trường, hộp kiểm → có/không, chữ → ô chữ. Toán tử "thuộc danh sách" nhập nhiều giá trị (thẻ). Giá trị luôn
 * trả ra dạng chuỗi như máy chủ lưu; nhiều giá trị nối bằng dấu phẩy.
 */
import { DatePicker, Input, InputNumber, Select } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';

import type { ConditionOperator, FieldType } from '@/types/enums';

/** Định dạng ngày lưu trong giá trị điều kiện. */
const DATE_FORMAT = 'YYYY-MM-DD';
const VALUE_MAX = 255;

/** Props của `ConditionValueInput`. */
interface ConditionValueInputProps {
  /** Kiểu trường đang chọn; `null` khi chưa chọn trường. */
  fieldType: FieldType | null;
  /** Các lựa chọn của trường chọn. */
  options: string[];
  /** Toán tử đang chọn. */
  operator: ConditionOperator | null;
  /** Giá trị hiện tại, dạng chuỗi. */
  value: string;
  /** Đổi giá trị. */
  onChange: (value: string) => void;
  /** Khoá ô. */
  disabled?: boolean;
  /** Tên ô cho trình đọc màn hình. */
  ariaLabel: string;
  /** `true` để tô viền đỏ. */
  invalid?: boolean;
}

/** Tách chuỗi "a,b,c" thành danh sách giá trị, bỏ ô trống. */
function splitValues(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

/** Ô nhập giá trị điều kiện theo kiểu trường. */
export function ConditionValueInput({ fieldType, options, operator, value, onChange, disabled, ariaLabel, invalid }: ConditionValueInputProps) {
  const { t } = useTranslation('e_workflow');
  const status = invalid ? 'error' : undefined;
  const common = { disabled: disabled || fieldType === null, 'aria-label': ariaLabel, status, style: { width: '100%' } } as const;
  const choiceOptions = options.map((option) => ({ value: option, label: option }));

  if (operator === 'IN') {
    // Trường chọn: chọn nhiều trong các lựa chọn có sẵn; kiểu khác: gõ từng giá trị rồi Enter
    return (
      <Select<string[]>
        {...common}
        mode={fieldType === 'SELECT' ? 'multiple' : 'tags'}
        options={fieldType === 'SELECT' ? choiceOptions : []}
        value={splitValues(value)}
        onChange={(values) => onChange(values.join(','))}
        placeholder={t('conditions.inPlaceholder')}
        tokenSeparators={[',']}
      />
    );
  }
  switch (fieldType) {
    case 'NUMBER':
      return (
        <InputNumber<number>
          {...common}
          value={value === '' ? null : Number(value)}
          onChange={(next) => onChange(next === null ? '' : String(next))}
          placeholder={t('conditions.valuePlaceholder')}
        />
      );
    case 'DATE':
      return (
        <DatePicker
          {...common}
          format="DD/MM/YYYY"
          value={value ? dayjs(value) : null}
          onChange={(next) => onChange(next ? next.format(DATE_FORMAT) : '')}
        />
      );
    case 'SELECT':
      return <Select<string> {...common} options={choiceOptions} value={value || undefined} onChange={(next) => onChange(next ?? '')} placeholder={t('conditions.valuePlaceholder')} />;
    case 'CHECKBOX':
      return (
        <Select<string>
          {...common}
          options={[
            { value: 'true', label: t('conditions.yes') },
            { value: 'false', label: t('conditions.no') },
          ]}
          value={value || undefined}
          onChange={(next) => onChange(next ?? '')}
          placeholder={t('conditions.valuePlaceholder')}
        />
      );
    default:
      return <Input {...common} maxLength={VALUE_MAX} value={value} onChange={(event) => onChange(event.target.value)} placeholder={t('conditions.valuePlaceholder')} />;
  }
}
