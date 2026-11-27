/**
 * Thuộc tính và ràng buộc của một trường mẫu đơn — dùng ở cột phải của trình dựng và trong hộp sửa trường. Hai phần: Hiển
 * thị (nhãn, mã, gợi ý, chú thích, điền sẵn, danh sách lựa chọn) và Ràng buộc (chỉ hiện ô có nghĩa với kiểu trường). Khối
 * "Thử nhập" dựng đúng ô nhập của trường để quản trị gõ thử và thấy ngay câu lỗi của mình. Bấm Áp dụng mới đổi trường trên
 * bố cục; lưu xuống máy chủ là nút Lưu của trình dựng. Ở cột phải, trình dựng còn tự áp dụng thay đổi đang dở khi người dùng
 * chọn trường khác, lưu hay rời trang — để thay đổi không mất im lặng.
 */
import { LockOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, DatePicker, Divider, Flex, Form, Input, InputNumber, Select, Tag, theme, Tooltip, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { FieldControl } from '@/components/form-renderer/FieldControl';
import { checkFieldDefinition, FIELD_KEY_PATTERN, FILE_SIZE_MAX_MB, FILE_SIZE_MIN_MB, hasLengthRules, hasOptions, hasPatternRule, type FieldProperty } from '@/lib/forms/fieldRules';
import type { FieldType } from '@/types/enums';
import { suggestFieldKey } from '@/utils/text/suggest';

import type { FieldReference } from '../types/form';
import { conditionText } from '../utils/conditionText';
import type { DraftField } from '../utils/fieldDraft';
import { type PropertyValues, toValues, buildField } from '../utils/fieldProperties';
import { OptionsEditor, TryItBlock, PatternTester } from './FieldPropertyParts';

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

/** Câu chú giải ô mã bị khoá: liệt kê các điều kiện đang dùng trường. */
function referencesText(references: FieldReference[], t: TFunction): string {
  return references.map((item) => t('field.referenceItem', { step: item.stepOrder, stepName: item.stepName, condition: conditionText(item.condition, t) })).join('; ');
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
