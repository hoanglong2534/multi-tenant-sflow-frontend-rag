/**
 * Biểu mẫu động dựng từ danh sách trường của mẫu đơn: nhãn, gợi ý, chú thích, giá trị điền sẵn, thứ tự đúng như cấu hình,
 * mỗi ô kiểm theo ràng buộc của trường và báo đúng câu lỗi quản trị đã soạn. Dùng ở trang xem trước mẫu đơn và trang soạn
 * đơn. Đổi bộ trường (ví dụ xem phiên bản khác) thì nơi gọi đặt `key` mới để biểu mẫu dựng lại giá trị ban đầu.
 * Mẫu đơn nhiều hơn 15 trường thì chia thành các khối 10 trường gập mở được — các ô vẫn nằm trong biểu mẫu khi khối gập.
 */
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Form, theme, type FormInstance } from 'antd';
import type { Rule } from 'antd/es/form';
import type { TFunction } from 'i18next';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { checkFieldValue, parseDefaultValue } from '@/lib/forms/fieldRules';
import type { FieldValue, FormFieldDefinition } from '@/types/form';

import { FieldControl } from './FieldControl';
import { fieldErrorText } from './fieldErrorText';

/** Số trường từ đó biểu mẫu chia thành khối gập mở. */
const GROUPING_THRESHOLD = 15;
/** Số trường mỗi khối khi chia. */
const GROUP_SIZE = 10;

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
  /** Giá trị đã lưu (đơn nháp) — đè lên giá trị điền sẵn; bỏ trống = chỉ dùng giá trị điền sẵn. */
  initialValues?: Record<string, FieldValue>;
  /**
   * Dựng ô cho trường tệp thay ô chọn tệp mặc định — trang soạn đơn dùng để tải tệp thật. Ô nhận `value`, `onChange` từ
   * biểu mẫu như mọi ô khác; giá trị phải là danh sách có `name`, `size` để luật kiểm đuôi và dung lượng chạy được.
   */
  renderFileField?: (field: FormFieldDefinition) => ReactNode;
  /** Nội dung thêm cạnh nhãn của từng ô — ví dụ dấu "Đã đổi" ở trang hiệu chỉnh đơn; trả `null` thì không thêm gì. */
  labelExtra?: (field: FormFieldDefinition) => ReactNode;
}

/** Props của một ô biểu mẫu. */
interface FieldItemProps {
  /** Trường. */
  field: FormFieldDefinition;
  /** Dựng ô tệp thay ô mặc định. */
  renderFileField?: (field: FormFieldDefinition) => ReactNode;
  /** Nội dung thêm cạnh nhãn. */
  labelExtra?: (field: FormFieldDefinition) => ReactNode;
}

/** Một ô của biểu mẫu kèm nhãn, chú thích và luật kiểm. */
function FieldItem({ field, renderFileField, labelExtra }: FieldItemProps) {
  const { t } = useTranslation('common');
  const control = field.fieldType === 'FILE' && renderFileField ? renderFileField(field) : <FieldControl field={field} />;
  return (
    <Form.Item
      name={field.fieldKey}
      label={
        labelExtra ? (
          <>
            {field.fieldLabel}
            {labelExtra(field)}
          </>
        ) : (
          field.fieldLabel
        )
      }
      extra={field.helpText ?? undefined}
      required={field.validation.isRequired}
      rules={[fieldRule(field, t)]}
      data-field-key={field.fieldKey}
    >
      {control}
    </Form.Item>
  );
}

/** Một khối trường gập mở được — khối gập chỉ ẩn đi, các ô vẫn ở trong biểu mẫu để giữ giá trị và kiểm lỗi. */
function FieldGroup({ title, defaultOpen, children }: { title: string; defaultOpen: boolean; children: ReactNode }) {
  const { token } = theme.useToken();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ marginBottom: token.margin }}>
      <Button type="text" icon={open ? <DownOutlined /> : <RightOutlined />} aria-expanded={open} onClick={() => setOpen(!open)} style={{ fontWeight: 600, paddingInline: 0 }}>
        {title}
      </Button>
      <div hidden={!open} style={{ paddingTop: token.paddingSM }}>
        {children}
      </div>
    </div>
  );
}

/** Chia danh sách trường thành các khối liên tiếp. */
function chunkFields(fields: FormFieldDefinition[]): FormFieldDefinition[][] {
  const groups: FormFieldDefinition[][] = [];
  for (let start = 0; start < fields.length; start += GROUP_SIZE) groups.push(fields.slice(start, start + GROUP_SIZE));
  return groups;
}

/** Biểu mẫu nhập dữ liệu theo cấu hình mẫu đơn. */
export function DynamicForm({ fields, form, disabled, onFieldChange, initialValues, renderFileField, labelExtra }: DynamicFormProps) {
  const { t } = useTranslation('common');
  const startValues = useMemo(() => ({ ...initialFieldValues(fields), ...initialValues }), [fields, initialValues]);
  const isGrouped = fields.length > GROUPING_THRESHOLD;
  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={startValues}
      disabled={disabled}
      onValuesChange={(changed: Record<string, FieldValue>) => {
        const [fieldKey] = Object.keys(changed);
        if (fieldKey) onFieldChange?.(fieldKey);
      }}
    >
      {isGrouped
        ? chunkFields(fields).map((group, index) => (
            <FieldGroup
              key={group[0]?.fieldKey ?? index}
              title={t('formRenderer.group', { from: index * GROUP_SIZE + 1, to: index * GROUP_SIZE + group.length })}
              defaultOpen={index === 0}
            >
              {group.map((field) => (
                <FieldItem key={field.fieldKey} field={field} renderFileField={renderFileField} labelExtra={labelExtra} />
              ))}
            </FieldGroup>
          ))
        : fields.map((field) => <FieldItem key={field.fieldKey} field={field} renderFileField={renderFileField} labelExtra={labelExtra} />)}
    </Form>
  );
}
