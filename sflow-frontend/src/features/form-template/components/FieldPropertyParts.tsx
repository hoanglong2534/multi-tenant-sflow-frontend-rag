/**
 * Ba khối con của khối thuộc tính trường: sửa danh sách lựa chọn, ô "Thử nhập" dựng đúng ô của trường để gõ thử,
 * và ô thử biểu thức kiểm định dạng.
 */
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Flex, Form, Input, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FieldControl } from '@/components/form-renderer/FieldControl';
import { fieldErrorText } from '@/components/form-renderer/fieldErrorText';
import { checkFieldValue, isValidPattern } from '@/lib/forms/fieldRules';
import type { FieldValue } from '@/types/form';

import type { DraftField } from '../utils/fieldDraft';

/** Danh sách lựa chọn: thêm, xoá, đổi thứ tự bằng nút lên, xuống. */
export function OptionsEditor({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation('d_form');
  const { token } = theme.useToken();
  return (
    <Form.List name="options">
      {(items, { add, remove, move }) => (
        <Flex vertical gap={token.marginXS}>
          {items.map((item, index) => (
            <Flex key={item.key} gap={token.marginXXS} align="flex-start">
              <Form.Item name={item.name} style={{ flex: 1, marginBottom: 0 }}>
                <Input
                  placeholder={t('field.optionPlaceholder', { n: index + 1 })}
                  aria-label={t('field.optionLabel', { n: index + 1 })}
                  maxLength={100}
                />
              </Form.Item>
              <Button
                type="text"
                size="small"
                icon={<ArrowUpOutlined />}
                aria-label={t('field.optionUp', { n: index + 1 })}
                disabled={disabled || index === 0}
                onClick={() => move(index, index - 1)}
              />
              <Button
                type="text"
                size="small"
                icon={<ArrowDownOutlined />}
                aria-label={t('field.optionDown', { n: index + 1 })}
                disabled={disabled || index === items.length - 1}
                onClick={() => move(index, index + 1)}
              />
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined />}
                aria-label={t('field.optionRemove', { n: index + 1 })}
                disabled={disabled}
                onClick={() => remove(item.name)}
              />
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
export function TryItBlock({ field }: { field: DraftField }) {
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
export function PatternTester({ pattern }: { pattern: string }) {
  const { t } = useTranslation('d_form');
  const [sample, setSample] = useState('');
  let result: string | null = null;
  if (pattern && sample) {
    if (!isValidPattern(pattern)) result = t('field.patternInvalid');
    else result = new RegExp(pattern).test(sample) ? t('field.patternMatch') : t('field.patternNoMatch');
  }
  return (
    <Flex vertical gap={4}>
      <Input
        size="small"
        value={sample}
        onChange={(event) => setSample(event.target.value)}
        placeholder={t('field.patternSample')}
        aria-label={t('field.patternSample')}
      />
      {result ? <Typography.Text type="secondary">{result}</Typography.Text> : null}
    </Flex>
  );
}
