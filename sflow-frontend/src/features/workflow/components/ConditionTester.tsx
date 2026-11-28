/**
 * Khối "Thử điều kiện" của trang điều kiện áp dụng bước: nhập giá trị mẫu cho từng trường đang dùng, bấm Thử để máy chủ chạy
 * đúng hàm đánh giá dùng khi gửi đơn thật, rồi hiện kết quả thoả hay không kèm giải thích từng vế. Không ghi gì.
 */
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { Alert, Button, Card, Col, Flex, Form, Row, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { isAppError } from '@/lib/api/envelope';

import { useEvaluateConditions } from '../api/workflowQueries';
import type { ConditionEvaluation, ConditionField, StepCondition } from '../types/workflow';

import { ConditionValueInput } from './ConditionValueInput';

/** Props của `ConditionTester`. */
interface ConditionTesterProps {
  /** Quy trình chứa bước. */
  workflowId: number;
  /** Bước đang cấu hình. */
  stepId: number;
  /** Thứ tự bước — dùng trong câu kết quả. */
  stepOrder: number;
  /** Các vế điều kiện đã đủ ba ô, theo thứ tự. */
  conditions: StepCondition[];
  /** Trường dùng được trong điều kiện. */
  fields: ConditionField[];
}

/** Tiền tố khoá lỗi máy chủ trả cho giá trị thử, ví dụ `values.so_ngay`. */
const VALUE_ERROR_PREFIX = 'values.';

/** Mã các trường có giá trị thử bị máy chủ báo sai ràng buộc. */
function invalidValueKeys(error: unknown): Set<string> {
  if (!isAppError(error)) return new Set();
  const valueKeys = error.fields.map((field) => field.key).filter((key) => key.startsWith(VALUE_ERROR_PREFIX));
  return new Set(valueKeys.map((key) => key.slice(VALUE_ERROR_PREFIX.length)));
}

/** Khối thử điều kiện với giá trị mẫu. */
export function ConditionTester({ workflowId, stepId, stepOrder, conditions, fields }: ConditionTesterProps) {
  const { t } = useTranslation('e_workflow');
  const { token } = theme.useToken();
  const evaluate = useEvaluateConditions();
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ConditionEvaluation | null>(null);
  const usedKeys = [...new Set(conditions.map((condition) => condition.fieldKey))];
  const usedFields = usedKeys.map((key) => fields.find((field) => field.fieldKey === key)).filter((field): field is ConditionField => field !== undefined);
  const labelOf = (fieldKey: string) => fields.find((field) => field.fieldKey === fieldKey)?.fieldLabel ?? fieldKey;

  const invalidKeys = invalidValueKeys(evaluate.error);

  const runTest = () => {
    setResult(null);
    evaluate.mutate({ workflowId, stepId, input: { conditions, values } }, { onSuccess: setResult });
  };

  if (conditions.length === 0) {
    return (
      <Card size="small" title={t('conditions.testTitle')}>
        <Typography.Text type="secondary">{t('conditions.testNeedOne')}</Typography.Text>
      </Card>
    );
  }

  return (
    <Card size="small" title={t('conditions.testTitle')} data-testid="condition-tester">
      <Flex vertical gap={token.marginSM}>
        <Typography.Text type="secondary">{t('conditions.testHint')}</Typography.Text>
        <Row gutter={token.marginSM}>
          {usedFields.map((field) => (
            <Col key={field.fieldKey} xs={24} md={12} lg={8}>
              <Form.Item
                label={field.fieldLabel}
                validateStatus={invalidKeys.has(field.fieldKey) ? 'error' : undefined}
                help={invalidKeys.has(field.fieldKey) ? t('conditions.invalidTestValue') : undefined}
                style={{ marginBottom: token.marginXS }}
              >
                <ConditionValueInput
                  fieldType={field.fieldType}
                  options={field.options}
                  operator="EQ"
                  value={values[field.fieldKey] ?? ''}
                  onChange={(value) => setValues((current) => ({ ...current, [field.fieldKey]: value }))}
                  ariaLabel={t('conditions.testValueOf', { name: field.fieldLabel })}
                  invalid={invalidKeys.has(field.fieldKey)}
                />
              </Form.Item>
            </Col>
          ))}
        </Row>
        <Flex>
          <Button onClick={runTest} loading={evaluate.isPending}>
            {t('conditions.test')}
          </Button>
        </Flex>
        {invalidKeys.size === 0 ? <FormErrorAlert error={evaluate.error} /> : null}
        {result ? (
          <Alert
            type={result.applies ? 'success' : 'info'}
            showIcon
            data-testid="condition-test-result"
            message={result.applies ? t('conditions.testApplies', { n: stepOrder }) : t('conditions.testSkipped', { n: stepOrder })}
            description={
              <Flex vertical gap={token.marginXXS}>
                {result.trace.map((entry) => (
                  <Typography.Text key={entry.orderIndex}>
                    {entry.result ? (
                      <CheckCircleFilled style={{ color: token.colorSuccess, marginInlineEnd: token.marginXS }} aria-hidden />
                    ) : (
                      <CloseCircleFilled style={{ color: token.colorError, marginInlineEnd: token.marginXS }} aria-hidden />
                    )}
                    {t('conditions.traceLine', {
                      field: labelOf(entry.fieldKey),
                      operator: t(`operator.${entry.operator}`),
                      value: entry.value,
                      actual: entry.actual ?? t('conditions.traceEmpty'),
                      result: entry.result ? t('conditions.traceTrue') : t('conditions.traceFalse'),
                    })}
                  </Typography.Text>
                ))}
              </Flex>
            }
          />
        ) : null}
      </Flex>
    </Card>
  );
}
