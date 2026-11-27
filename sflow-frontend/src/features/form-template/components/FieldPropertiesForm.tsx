/**
 * Thuộc tính và ràng buộc của một trường mẫu đơn — dùng ở cột phải của trình dựng và trong hộp sửa trường. Hai phần: Hiển
 * thị (nhãn, mã, gợi ý, chú thích, điền sẵn, danh sách lựa chọn) và Ràng buộc (chỉ hiện ô có nghĩa với kiểu trường). Khối
 * "Thử nhập" dựng đúng ô nhập của trường để quản trị gõ thử và thấy ngay câu lỗi của mình. Bấm Áp dụng mới đổi trường trên
 * bố cục; lưu xuống máy chủ là nút Lưu của trình dựng. Ở cột phải, trình dựng còn tự áp dụng thay đổi đang dở khi người dùng
 * chọn trường khác, lưu hay rời trang — để thay đổi không mất im lặng.
 */
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, LockOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, DatePicker, Divider, Flex, Form, Input, InputNumber, Select, Tag, theme, Tooltip, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { boundToDay, FieldControl } from '@/components/form-renderer/FieldControl';
import { fieldErrorText } from '@/components/form-renderer/fieldErrorText';
import {
  checkFieldDefinition,
  checkFieldValue,
  dateToNumber,
  FIELD_KEY_PATTERN,
  FILE_SIZE_MAX_MB,
  FILE_SIZE_MIN_MB,
  hasLengthRules,
  hasOptions,
  hasPatternRule,
  hasRangeRules,
  isValidPattern,
  parseDefaultValue,
  type FieldProperty,
} from '@/lib/forms/fieldRules';
import type { FieldType } from '@/types/enums';
import type { FieldValue } from '@/types/form';
import { suggestFieldKey } from '@/utils/text/suggest';
import { API_DATE_FORMAT } from '@/utils/format/dateTime';

import type { FieldReference } from '../types/form';
import { conditionText } from '../utils/conditionText';
import type { DraftField } from '../utils/fieldDraft';

/** Bốn biểu thức định dạng mẫu chọn nhanh. */
const PATTERN_PRESETS = [
  { key: 'phone', pattern: '^0\\d{9}$' },
  { key: 'email', pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' },
  { key: 'taxCode', pattern: '^\\d{10}(-\\d{3})?$' },
  { key: 'alphanumeric', pattern: '^[A-Za-z0-9]+$' },
] as const;
/** Đuôi tệp gợi ý sẵn. */
const SUGGESTED_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'jpg', 'png'];
const DISPLAY_DATE = 'DD/MM/YYYY';

/** Giá trị các ô của khối thuộc tính. Ngày nhỏ nhất, lớn nhất tách riêng vì ô chọn ngày giữ giá trị dạng ngày. */
interface PropertyValues {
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

/** Kết quả áp dụng thay đổi đang dở: `updated` là trường sau khi áp dụng (`null` khi không có gì đổi); `ok: false` khi còn lỗi. */
export type PendingCommit = { ok: true; updated: DraftField | null } | { ok: false };

/** Props của `FieldPropertiesForm`. */
interface FieldPropertiesFormProps {
  /** Trường đang sửa. */
  field: DraftField;
  /** Mã của các trường khác — để báo trùng. */
  otherKeys: ReadonlySet<string>;
  /** Điều kiện quy trình đang dùng trường — khác rỗng thì khoá ô mã. */
  references: FieldReference[];
  /** Ô đang bị máy chủ báo sai — tô đỏ khi mở. */
  serverErrors: FieldProperty[];
  /** Bấm Áp dụng với cấu hình hợp lệ. */
  onApply: (field: DraftField) => void;
  /** Bấm Huỷ; bỏ trống thì không có nút Huỷ (cột phải). */
  onCancel?: () => void;
  /** Khoá mọi ô — người chỉ được xem. */
  readOnly?: boolean;
  /** Chỗ trình dựng gọi để áp dụng thay đổi đang dở trước khi chọn trường khác, lưu hay rời trang. */
  commitRef?: MutableRefObject<(() => Promise<PendingCommit>) | null>;
  /** Báo có thay đổi chưa áp dụng hay không — để trình dựng tính là "có thay đổi chưa lưu". */
  onPendingChange?: (pending: boolean) => void;
}

/** Tên ô trên biểu mẫu ứng với một ô cấu hình — mốc ngày dùng ô chọn ngày riêng. */
function formItemOf(property: FieldProperty, fieldType: FieldType): keyof PropertyValues {
  if (fieldType === 'DATE' && property === 'minValue') return 'minDate';
  if (fieldType === 'DATE' && property === 'maxValue') return 'maxDate';
  return property;
}

/** Giá trị ban đầu của các ô từ trường đang sửa. */
function toValues(field: DraftField): PropertyValues {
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
function buildField(base: DraftField, values: Partial<PropertyValues>): DraftField {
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
      minValue: hasRangeRules(type) ? (isDate ? dayToBound(values.minDate) : (values.minValue ?? null)) : null,
      maxValue: hasRangeRules(type) ? (isDate ? dayToBound(values.maxDate) : (values.maxValue ?? null)) : null,
      customPattern: hasPatternRule(type) ? blank(values.customPattern) : null,
      allowedExtensions: type === 'FILE' ? (values.allowedExtensions ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean) : null,
      maxSizeMb: type === 'FILE' ? (values.maxSizeMb ?? null) : null,
      errorMessage: blank(values.errorMessage),
    },
  };
}

/** Câu chú giải ô mã bị khoá: liệt kê các điều kiện đang dùng trường. */
function referencesText(references: FieldReference[], t: TFunction): string {
  return references.map((item) => t('field.referenceItem', { step: item.stepOrder, stepName: item.stepName, condition: conditionText(item.condition, t) })).join('; ');
}

/** Danh sách lựa chọn: thêm, xoá, đổi thứ tự bằng nút lên, xuống. */
function OptionsEditor({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  return (
    <Form.List name="options">
      {(items, { add, remove, move }) => (
        <Flex vertical gap={token.marginXS}>
          {items.map((item, index) => (
            <Flex key={item.key} gap={token.marginXXS} align="flex-start">
              <Form.Item name={item.name} style={{ flex: 1, marginBottom: 0 }}>
                <Input placeholder={t('field.optionPlaceholder', { n: index + 1 })} aria-label={t('field.optionLabel', { n: index + 1 })} maxLength={100} />
              </Form.Item>
              <Button type="text" size="small" icon={<ArrowUpOutlined />} aria-label={t('field.optionUp', { n: index + 1 })} disabled={disabled || index === 0} onClick={() => move(index, index - 1)} />
              <Button
                type="text"
                size="small"
                icon={<ArrowDownOutlined />}
                aria-label={t('field.optionDown', { n: index + 1 })}
                disabled={disabled || index === items.length - 1}
                onClick={() => move(index, index + 1)}
              />
              <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label={t('field.optionRemove', { n: index + 1 })} disabled={disabled} onClick={() => remove(item.name)} />
            </Flex>
          ))}
          <Button type="dashed" icon={<PlusOutlined />} disabled={disabled} onClick={() => add('')}>
            {t('field.addOption')}
          </Button>
        </Flex>
      )}
    </Form.List>
  );
}

/** Khối thử: dựng ô nhập của trường theo cấu hình đang soạn, gõ thử thì hiện câu lỗi như người dùng cuối sẽ thấy. */
function TryItBlock({ field }: { field: DraftField }) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const [value, setValue] = useState<FieldValue>(null);
  const [touched, setTouched] = useState(false);
  const error = touched ? checkFieldValue(field, value) : null;
  return (
    <Flex vertical gap={token.marginXS} data-testid="field-try-it">
      <Typography.Text strong>{t('field.tryIt')}</Typography.Text>
      <Typography.Text type="secondary">{field.fieldLabel || t('field.tryItUnnamed')}</Typography.Text>
      <FieldControl
        field={field}
        value={value}
        onChange={(next) => {
          setValue(next);
          setTouched(true);
        }}
      />
      {error ? (
        <Typography.Text type="danger" data-testid="field-try-error">
          {fieldErrorText(field, error, t)}
        </Typography.Text>
      ) : null}
      {touched && !error ? <Typography.Text type="success">{t('field.tryItValid')}</Typography.Text> : null}
    </Flex>
  );
}

/** Ô thử biểu thức định dạng: gõ một chuỗi, báo khớp hay không. */
function PatternTester({ pattern }: { pattern: string }) {
  const { t } = useTranslation('d_form');
  const [sample, setSample] = useState('');
  let result: string | null = null;
  if (pattern && sample) {
    if (!isValidPattern(pattern)) result = t('field.patternInvalid');
    else result = new RegExp(pattern).test(sample) ? t('field.patternMatch') : t('field.patternNoMatch');
  }
  return (
    <Flex vertical gap={4}>
      <Input size="small" value={sample} onChange={(event) => setSample(event.target.value)} placeholder={t('field.patternSample')} aria-label={t('field.patternSample')} />
      {result ? <Typography.Text type="secondary">{result}</Typography.Text> : null}
    </Flex>
  );
}

/** Khối sửa thuộc tính và ràng buộc của một trường. */
export function FieldPropertiesForm(props: FieldPropertiesFormProps) {
  const { field, otherKeys, references, serverErrors, onApply, onCancel, readOnly = false, commitRef, onPendingChange } = props;
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const [form] = Form.useForm<PropertyValues>();
  const [keyTouched, setKeyTouched] = useState(field.id !== null);
  const [optionsError, setOptionsError] = useState<string | null>(serverErrors.includes('options') ? t('field.serverInvalid') : null);
  const watched = Form.useWatch([], { form, preserve: true }) as Partial<PropertyValues> | undefined;
  const draft = buildField(field, watched ?? toValues(field));
  const type = field.fieldType;
  const keyLocked = references.length > 0;
  // So bản dựng từ các ô với bản dựng từ trường gốc (cùng một cách chuẩn hoá) để biết có thay đổi chưa áp dụng
  const appliedSignature = useMemo(() => JSON.stringify(buildField(field, toValues(field))), [field]);
  const pending = JSON.stringify(draft) !== appliedSignature;
  const [commitFailed, setCommitFailed] = useState(false);

  useEffect(() => {
    onPendingChange?.(pending);
  }, [pending, onPendingChange]);
  // Khối bị tháo (chọn trường khác, xoá trường) thì không còn gì dở
  useEffect(() => () => onPendingChange?.(false), [onPendingChange]);

  // Lỗi máy chủ trả về cho trường này — tô đỏ ô tương ứng ngay khi mở. So bằng chuỗi để lần vẽ lại của trang (mảng mới cùng
  // nội dung) không tô lại ô người dùng vừa sửa
  const errorSignature = serverErrors.join(',');
  const serverErrorText = t('field.serverInvalid');
  useEffect(() => {
    if (errorSignature === '') return;
    const properties = errorSignature.split(',') as FieldProperty[];
    form.setFields(properties.map((property) => ({ name: formItemOf(property, type), errors: [serverErrorText] })));
  }, [form, errorSignature, type, serverErrorText]);

  /** Kiểm các ô rồi dựng trường mới; còn lỗi thì tô lỗi lên ô và trả `null`. */
  const validateAndBuild = async (): Promise<DraftField | null> => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return null;
    const built = buildField(field, values);
    const problems = checkFieldDefinition(built);
    // Danh sách lựa chọn là một nhóm ô, không có ô riêng để gắn lỗi — hiện câu lỗi dưới cả nhóm
    const optionProblem = problems.find((problem) => problem.property === 'options');
    setOptionsError(optionProblem ? t(`field.problem.${optionProblem.kind}`) : null);
    const otherProblems = problems.filter((problem) => problem.property !== 'options');
    form.setFields(otherProblems.map((problem) => ({ name: formItemOf(problem.property, type), errors: [t(`field.problem.${problem.kind}`)] })));
    if (problems.length > 0) return null;
    return built;
  };

  const apply = async () => {
    const built = await validateAndBuild();
    if (built) onApply(built);
  };

  /** Bỏ thay đổi chưa áp dụng, đưa các ô về như trường đang có trên bố cục. */
  const discard = () => {
    form.resetFields();
    form.setFieldsValue(toValues(field));
    setOptionsError(null);
    setCommitFailed(false);
  };

  // Trao cho trình dựng hàm áp dụng thay đổi đang dở — gán lại mỗi lần vẽ để hàm luôn đọc đúng giá trị mới nhất
  useEffect(() => {
    if (!commitRef) return undefined;
    commitRef.current = async () => {
      if (!pending) return { ok: true, updated: null };
      const built = await validateAndBuild();
      setCommitFailed(built === null);
      return built ? { ok: true, updated: built } : { ok: false };
    };
    return () => {
      commitRef.current = null;
    };
  });

  const onLabelChange = (label: string) => {
    if (!keyTouched && !keyLocked) form.setFieldValue('fieldKey', suggestFieldKey(label));
  };

  return (
    <Form<PropertyValues>
      form={form}
      layout="vertical"
      size="small"
      initialValues={toValues(field)}
      disabled={readOnly}
    >
      {commitFailed ? (
        <Alert
          type="error"
          showIcon
          data-testid="field-pending-invalid"
          style={{ marginBottom: token.marginSM }}
          message={t('field.pendingInvalid')}
          action={
            <Button size="small" onClick={discard}>
              {t('field.discard')}
            </Button>
          }
        />
      ) : null}
      <Flex align="center" gap={token.marginXS} style={{ marginBottom: token.marginSM }}>
        <Typography.Text type="secondary">{t('field.type')}</Typography.Text>
        <Tag>{t(`fieldType.${type}`)}</Tag>
      </Flex>
      <Typography.Title level={5}>{t('field.displaySection')}</Typography.Title>
      <Form.Item name="fieldLabel" label={t('field.label')} rules={[{ required: true, whitespace: true, message: t('field.labelRequired') }, { max: 200 }]}>
        <Input maxLength={200} onChange={(event) => onLabelChange(event.target.value)} />
      </Form.Item>
      <Form.Item
        name="fieldKey"
        label={t('field.key')}
        extra={keyLocked ? <Typography.Text type="warning">{t('field.keyLocked', { list: referencesText(references, t) })}</Typography.Text> : t('field.keyHint')}
        rules={[
          { required: true, message: t('field.keyRequired') },
          { pattern: FIELD_KEY_PATTERN, message: t('field.keyPattern') },
          {
            validator: async (_rule, value: string) => {
              if (otherKeys.has(value?.trim())) throw new Error(t('field.keyDuplicate', { key: value }));
            },
          },
        ]}
      >
        <Input
          maxLength={50}
          disabled={readOnly || keyLocked}
          prefix={keyLocked ? <LockOutlined aria-hidden /> : undefined}
          onChange={() => setKeyTouched(true)}
          style={{ fontFamily: token.fontFamilyCode }}
        />
      </Form.Item>
      {type !== 'FILE' ? (
        <Form.Item name="placeholder" label={type === 'CHECKBOX' ? t('field.checkboxText') : t('field.placeholder')} rules={[{ max: 255 }]}>
          <Input maxLength={255} />
        </Form.Item>
      ) : null}
      <Form.Item name="helpText" label={t('field.helpText')} rules={[{ max: 500 }]}>
        <Input.TextArea maxLength={500} autoSize={{ minRows: 1 }} />
      </Form.Item>
      {hasOptions(type) ? (
        <Form.Item
          label={t('field.options')}
          extra={type === 'CHECKBOX' ? t('field.checkboxOptionsHint') : t('field.selectOptionsHint')}
          required={type === 'SELECT'}
          validateStatus={optionsError ? 'error' : undefined}
          help={optionsError ?? undefined}
        >
          <OptionsEditor disabled={readOnly} />
        </Form.Item>
      ) : null}
      {type !== 'FILE' ? (
        <Form.Item name="defaultValue" label={t('field.defaultValue')}>
          <FieldControl field={{ ...draft, validation: { ...draft.validation, isRequired: false } }} disabled={readOnly} />
        </Form.Item>
      ) : null}

      <Divider style={{ margin: `${token.marginSM}px 0` }} />
      <Typography.Title level={5}>{t('field.rulesSection')}</Typography.Title>
      <Form.Item name="isRequired" valuePropName="checked">
        <Checkbox>{type === 'CHECKBOX' ? t('field.requiredCheckbox') : t('field.required')}</Checkbox>
      </Form.Item>
      {hasLengthRules(type) ? (
        <Flex gap={token.marginXS}>
          <Form.Item name="minLength" label={t('field.minLength')} style={{ flex: 1 }}>
            <InputNumber<number> min={0} max={65535} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="maxLength" label={t('field.maxLength')} style={{ flex: 1 }}>
            <InputNumber<number> min={0} max={65535} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        </Flex>
      ) : null}
      {type === 'NUMBER' ? (
        <Flex gap={token.marginXS}>
          <Form.Item name="minValue" label={t('field.minValue')} style={{ flex: 1 }}>
            <InputNumber<number> style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="maxValue" label={t('field.maxValue')} style={{ flex: 1 }}>
            <InputNumber<number> style={{ width: '100%' }} />
          </Form.Item>
        </Flex>
      ) : null}
      {type === 'DATE' ? (
        <Flex gap={token.marginXS}>
          <Form.Item name="minDate" label={t('field.minDate')} style={{ flex: 1 }}>
            <DatePicker format={DISPLAY_DATE} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="maxDate" label={t('field.maxDate')} style={{ flex: 1 }}>
            <DatePicker format={DISPLAY_DATE} style={{ width: '100%' }} />
          </Form.Item>
        </Flex>
      ) : null}
      {hasPatternRule(type) ? (
        <Form.Item label={t('field.pattern')} extra={t('field.patternHint')}>
          <Flex vertical gap={token.marginXS}>
            <Form.Item name="customPattern" noStyle>
              <Input maxLength={255} style={{ fontFamily: token.fontFamilyCode }} aria-label={t('field.pattern')} />
            </Form.Item>
            <Flex wrap gap={token.marginXXS}>
              {PATTERN_PRESETS.map((preset) => (
                <Tooltip key={preset.key} title={preset.pattern}>
                  <Button size="small" disabled={readOnly} onClick={() => form.setFieldValue('customPattern', preset.pattern)}>
                    {t(`field.preset.${preset.key}`)}
                  </Button>
                </Tooltip>
              ))}
            </Flex>
            <PatternTester pattern={draft.validation.customPattern ?? ''} />
          </Flex>
        </Form.Item>
      ) : null}
      {type === 'FILE' ? (
        <>
          <Form.Item name="allowedExtensions" label={t('field.extensions')} required>
            <Select mode="tags" tokenSeparators={[',', ' ']} options={SUGGESTED_EXTENSIONS.map((extension) => ({ value: extension, label: extension }))} />
          </Form.Item>
          <Form.Item name="maxSizeMb" label={t('field.maxSize')} required>
            <InputNumber<number> min={FILE_SIZE_MIN_MB} max={FILE_SIZE_MAX_MB} precision={0} addonAfter="MB" style={{ width: '100%' }} />
          </Form.Item>
        </>
      ) : null}
      <Form.Item name="errorMessage" label={t('field.errorMessage')} extra={t('field.errorMessageHint')} rules={[{ max: 255 }]}>
        <Input.TextArea maxLength={255} autoSize={{ minRows: 2 }} />
      </Form.Item>

      {readOnly ? null : (
        <>
          <Divider style={{ margin: `${token.marginSM}px 0` }} />
          <TryItBlock key={JSON.stringify(draft.validation) + (draft.options ?? []).join('|')} field={draft} />
          {serverErrors.length > 0 ? <Alert type="error" showIcon style={{ marginTop: token.marginSM }} message={t('field.serverErrors')} /> : null}
          <Flex justify="flex-end" gap={token.marginXS} style={{ marginTop: token.margin }}>
            {onCancel ? <Button onClick={onCancel}>{t('common:action.cancel')}</Button> : null}
            {!onCancel && pending && !commitFailed ? <Button onClick={discard}>{t('field.discard')}</Button> : null}
            <Button type="primary" onClick={() => void apply()}>
              {t('field.apply')}
            </Button>
          </Flex>
        </>
      )}
    </Form>
  );
}
