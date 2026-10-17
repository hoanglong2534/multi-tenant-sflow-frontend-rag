/**
 * Biểu mẫu động dựng từ danh sách trường của mẫu đơn: nhãn, gợi ý, chú thích, giá trị điền sẵn, thứ tự đúng như cấu hình,
 * mỗi ô kiểm theo ràng buộc của trường và báo đúng câu lỗi quản trị đã soạn. Dùng ở trang xem trước mẫu đơn; trang tạo đơn
 * dùng lại. Đổi bộ trường (ví dụ xem phiên bản khác) thì nơi gọi đặt `key` mới để biểu mẫu dựng lại giá trị điền sẵn.
 */
import { Form, type FormInstance } from 'antd';
import type { Rule } from 'antd/es/form';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { checkFieldValue, parseDefaultValue } from '@/lib/forms/fieldRules';
import type { FieldValue, FormFieldDefinition } from '@/types/form';

import { FieldControl } from './FieldControl';
import { fieldErrorText } from './fieldErrorText';

/** Luật kiểm của antd cho một trường: chạy bộ kiểm dùng chung, báo câu lỗi tuỳ biến hoặc câu mặc định. */
export function fieldRule(field: FormFieldDefinition, t: TFunction): Rule {
  return {
    validator: async (_rule, value: FieldValue | undefined) => {
      const error = checkFieldValue(field, value ?? null);
      if (error) throw new Error(fieldErrorText(field, error, t));
    },
  };
}

/** Giá trị ban đầu của biểu mẫu: giá trị điền sẵn của từng trường theo mã trường. */
export function initialFieldValues(fields: FormFieldDefinition[]): Record<string, FieldValue> {
  return Object.fromEntries(fields.map((field) => [field.fieldKey, parseDefaultValue(field)]));
}

/** Props của `DynamicForm`. */
interface DynamicFormProps {
  /** Các trường theo thứ tự hiển thị. */
  fields: FormFieldDefinition[];
  /** Biểu mẫu antd do nơi gọi giữ — để gọi `validateFields`, đọc giá trị. */
  form: FormInstance;
  /** Khoá mọi ô. */
  disabled?: boolean;
  /** Báo khi người dùng sửa một ô; nhận mã trường vừa sửa. */
  onFieldChange?: (fieldKey: string) => void;
}

/** Biểu mẫu nhập dữ liệu theo cấu hình mẫu đơn. */
export function DynamicForm({ fields, form, disabled, onFieldChange }: DynamicFormProps) {
  const { t } = useTranslation('common');
  const initialValues = useMemo(() => initialFieldValues(fields), [fields]);
  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={initialValues}
      disabled={disabled}
      onValuesChange={(changed: Record<string, FieldValue>) => {
        const [fieldKey] = Object.keys(changed);
        if (fieldKey) onFieldChange?.(fieldKey);
      }}
    >
      {fields.map((field) => (
        <Form.Item
          key={field.fieldKey}
          name={field.fieldKey}
          label={field.fieldLabel}
          extra={field.helpText ?? undefined}
          required={field.validation.isRequired}
          rules={[fieldRule(field, t)]}
          data-field-key={field.fieldKey}
        >
          <FieldControl field={field} />
        </Form.Item>
      ))}
    </Form>
  );
}
