/**
 * Ô nhập của một trường mẫu đơn, đổi điều khiển theo kiểu trường: chữ, chữ dài tự giãn, số, ngày, chọn một, hộp kiểm một ô
 * hoặc nhiều ô, tệp. Dùng trong biểu mẫu động (`DynamicForm`) và khối nhập thử của trình dựng mẫu đơn. Trường tệp chỉ chọn
 * tệp để kiểm đuôi và dung lượng — không tải lên đâu cả.
 */
import { UploadOutlined } from '@ant-design/icons';
import { Button, Checkbox, DatePicker, Input, InputNumber, Select, Typography, Upload, type UploadFile } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';

import { dateToNumber, isCheckboxGroup, numberToDate } from '@/lib/forms/fieldRules';
import type { FieldValue, FormFieldDefinition, PickedFile } from '@/types/form';

/** Định dạng ngày hiện trên ô chọn ngày. */
const DISPLAY_DATE = 'DD/MM/YYYY';
/** Định dạng ngày lưu trong giá trị trường. */
const VALUE_DATE = 'YYYY-MM-DD';
/** Số dòng tối thiểu của ô chữ dài. */
const TEXTAREA_MIN_ROWS = 3;

/** Props của `FieldControl` — `value`, `onChange` do `Form.Item` của antd truyền vào. */
export interface FieldControlProps {
  /** Trường cần dựng ô nhập. */
  field: FormFieldDefinition;
  /** Giá trị hiện tại. */
  value?: FieldValue;
  /** Báo giá trị mới. */
  onChange?: (value: FieldValue) => void;
  /** Khoá ô nhập. */
  disabled?: boolean;
  /** Mã phần tử của ô — để nhãn trỏ đúng ô (antd tự truyền). */
  id?: string;
}

/** `true` khi một ngày nằm ngoài mốc sớm nhất, muộn nhất của trường. */
function isOutsideRange(field: FormFieldDefinition, day: Dayjs): boolean {
  const asNumber = dateToNumber(day.format(VALUE_DATE));
  if (asNumber === null) return false;
  const { minValue, maxValue } = field.validation;
  return (minValue !== null && asNumber < minValue) || (maxValue !== null && asNumber > maxValue);
}

/** Ô chọn tệp: giữ danh sách tệp người dùng chọn, không tải lên. */
function FileControl({ field, value, onChange, disabled, id }: FieldControlProps) {
  const { t } = useTranslation('common');
  const files = Array.isArray(value) ? (value as PickedFile[]) : [];
  const fileList: UploadFile[] = files.map((file, index) => ({ uid: `${index}-${file.name}`, name: file.name, size: file.size, status: 'done' }));
  const extensions = field.validation.allowedExtensions ?? [];
  const accept = extensions.map((extension) => `.${extension}`).join(',');
  return (
    <div>
      <Upload
        id={id}
        multiple
        accept={accept || undefined}
        disabled={disabled}
        fileList={fileList}
        beforeUpload={() => false}
        onChange={({ fileList: next }) => onChange?.(next.map((file) => ({ name: file.name, size: file.size ?? 0 })))}
      >
        <Button icon={<UploadOutlined />} disabled={disabled}>
          {t('formRenderer.pickFile')}
        </Button>
      </Upload>
      <Typography.Text type="secondary">
        {t('formRenderer.fileHint', { extensions: extensions.join(', '), max: field.validation.maxSizeMb ?? 0 })}
      </Typography.Text>
    </div>
  );
}

/** Ô nhập của một trường mẫu đơn. */
export function FieldControl({ field, value, onChange, disabled, id }: FieldControlProps) {
  const { t } = useTranslation('common');
  const placeholder = field.placeholder ?? undefined;
  switch (field.fieldType) {
    case 'TEXT':
      return <Input id={id} value={typeof value === 'string' ? value : ''} placeholder={placeholder} disabled={disabled} onChange={(event) => onChange?.(event.target.value)} />;
    case 'TEXTAREA':
      return (
        <Input.TextArea
          id={id}
          value={typeof value === 'string' ? value : ''}
          placeholder={placeholder}
          disabled={disabled}
          autoSize={{ minRows: TEXTAREA_MIN_ROWS }}
          onChange={(event) => onChange?.(event.target.value)}
        />
      );
    case 'NUMBER':
      return (
        <InputNumber<number>
          id={id}
          value={typeof value === 'number' ? value : null}
          placeholder={placeholder}
          disabled={disabled}
          style={{ width: '100%' }}
          onChange={(next) => onChange?.(next)}
        />
      );
    case 'DATE':
      return (
        <DatePicker
          id={id}
          value={typeof value === 'string' && value ? dayjs(value) : null}
          format={DISPLAY_DATE}
          placeholder={placeholder ?? t('formRenderer.chooseDate')}
          disabled={disabled}
          disabledDate={(day) => isOutsideRange(field, day)}
          style={{ width: '100%' }}
          onChange={(day) => onChange?.(day ? day.format(VALUE_DATE) : null)}
        />
      );
    case 'SELECT':
      return (
        <Select<string>
          id={id}
          value={typeof value === 'string' && value ? value : undefined}
          placeholder={placeholder ?? t('formRenderer.choose')}
          disabled={disabled}
          allowClear
          options={(field.options ?? []).map((option) => ({ value: option, label: option }))}
          onChange={(next) => onChange?.(next ?? null)}
        />
      );
    case 'CHECKBOX':
      if (isCheckboxGroup(field)) {
        return (
          <Checkbox.Group
            value={Array.isArray(value) ? (value as string[]) : []}
            disabled={disabled}
            options={(field.options ?? []).map((option) => ({ value: option, label: option }))}
            onChange={(next) => onChange?.(next.map(String))}
          />
        );
      }
      return (
        <Checkbox id={id} checked={value === true} disabled={disabled} onChange={(event) => onChange?.(event.target.checked)}>
          {placeholder ?? t('formRenderer.yes')}
        </Checkbox>
      );
    case 'FILE':
      return <FileControl field={field} value={value} onChange={onChange} disabled={disabled} id={id} />;
  }
}

/** Đổi mốc ngày dạng số `yyyyMMdd` thành ngày để hiện trên ô chọn ngày; `null` khi không đặt. */
export function boundToDay(bound: number | null): Dayjs | null {
  return bound === null ? null : dayjs(numberToDate(bound));
}
