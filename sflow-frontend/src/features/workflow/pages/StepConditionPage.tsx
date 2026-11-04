/**
 * Trang Cấu hình điều kiện áp dụng bước: khai các vế "trường · toán tử · giá trị" quyết định bước được thực hiện hay bị bỏ
 * qua — cách duy nhất để rẽ nhánh, không có ô nhập biểu thức tự do. Trường chỉ chọn trong các trường có ở mọi mẫu đơn đang
 * dùng quy trình; toán tử và ô giá trị đổi theo kiểu trường. Có khối thử với giá trị mẫu. Dữ liệu lấy qua hook ở
 * workflowQueries.ts.
 */
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Col, Flex, Radio, Row, Select, Skeleton, theme, Typography } from 'antd';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';
import { LOGIC_OPERATORS, type ConditionOperator, type LogicOperator } from '@/types/enums';

import { useAssignedForms, useConditionFields, useSaveConditions, useWorkflow } from '../api/workflowQueries';
import { ConditionSetupGuide } from '../components/ConditionSetupGuide';
import { ConditionTester } from '../components/ConditionTester';
import { ConditionValueInput } from '../components/ConditionValueInput';
import { MAX_CONDITIONS, type ConditionField, type StepCondition, type WorkflowDetail, type WorkflowStep } from '../types/workflow';

/** Rich text của câu dẫn và trạng thái rỗng. */
const RICH = { b: <strong /> };

/** Một dòng điều kiện đang soạn. */
interface ConditionRow {
  /** Khoá dòng trong trang (không lưu). */
  key: number;
  /** Mã trường; `null` khi chưa chọn. */
  fieldKey: string | null;
  /** Toán tử; `null` khi chưa chọn. */
  operator: ConditionOperator | null;
  /** Giá trị, dạng chuỗi. */
  value: string;
  /** Cách nối với dòng liền trước (dòng đầu bỏ qua). */
  logicOperator: LogicOperator;
}

/** Đọc số nguyên dương từ chuỗi; `null` khi không có hoặc sai. */
function parseId(value: string | undefined): number | null {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** `true` khi dòng đã đủ ba ô. */
function isComplete(row: ConditionRow): boolean {
  return row.fieldKey !== null && row.operator !== null && row.value.trim() !== '';
}

/** Đổi các dòng đang soạn thành dãy điều kiện gửi lên — chỉ lấy dòng đủ ba ô. */
function toConditions(rows: ConditionRow[]): StepCondition[] {
  return rows.filter(isComplete).map((row, index) => ({
    fieldKey: row.fieldKey ?? '',
    operator: row.operator ?? 'EQ',
    value: row.value.trim(),
    logicOperator: index === 0 ? null : row.logicOperator,
  }));
}

/** Số dòng có lỗi máy chủ trả về, theo khoá `conditions[i].…`. */
function serverRowErrors(error: unknown): Set<number> {
  if (!isAppError(error)) return new Set();
  const indexes = error.fields
    .map((field) => /^conditions\[(\d+)\]/.exec(field.key)?.[1])
    .filter((index): index is string => index !== undefined)
    .map(Number);
  return new Set(indexes);
}

/** Biểu mẫu điều kiện của một bước đã nạp xong. */
function ConditionEditor({ workflow, step, fields }: { workflow: WorkflowDetail; step: WorkflowStep; fields: ConditionField[] }) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const forms = useAssignedForms(workflow.id, true);
  const saveConditions = useSaveConditions();
  const initialRows = step.conditions.map(
    (condition, index): ConditionRow => ({ key: index, fieldKey: condition.fieldKey, operator: condition.operator, value: condition.value, logicOperator: condition.logicOperator ?? 'AND' }),
  );
  const [rows, setRows] = useState<ConditionRow[]>(initialRows);
  const [nextKey, setNextKey] = useState(initialRows.length);
  // Sau lần bấm Lưu đầu tiên mới tô dòng thiếu ô — tránh báo lỗi ngay khi vừa thêm dòng
  const [submitted, setSubmitted] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const hasForms = fields.length > 0;
  const fieldOf = (fieldKey: string | null) => fields.find((field) => field.fieldKey === fieldKey) ?? null;
  const rowErrors = serverRowErrors(saveConditions.error);
  const isDirty = JSON.stringify(toConditions(rows)) !== JSON.stringify(step.conditions) || rows.some((row) => !isComplete(row));
  const backToSteps = () => navigate(screenPath('SCR-46', { workflowId: workflow.id }));

  const updateRow = (key: number, patch: Partial<ConditionRow>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const addRow = () => {
    setRows((current) => [...current, { key: nextKey, fieldKey: null, operator: null, value: '', logicOperator: 'AND' }]);
    setNextKey((key) => key + 1);
  };
  const removeRow = (key: number) => setRows((current) => current.filter((row) => row.key !== key));

  /** Đổi trường: toán tử và giá trị cũ có thể không hợp kiểu mới nên đặt lại. */
  const changeField = (row: ConditionRow, fieldKey: string) => {
    const field = fieldOf(fieldKey);
    const keepOperator = row.operator !== null && (field?.operators.includes(row.operator) ?? false);
    updateRow(row.key, { fieldKey, operator: keepOperator ? row.operator : (field?.operators[0] ?? null), value: '' });
  };

  /** Lưu; trả `true` khi xong. Dòng thiếu ô thì không gửi, chỉ tô đỏ. */
  const persist = async (): Promise<boolean> => {
    setSubmitted(true);
    if (rows.some((row) => !isComplete(row))) return false;
    try {
      await saveConditions.mutateAsync({ workflowId: workflow.id, stepId: step.id, conditions: toConditions(rows) });
      return true;
    } catch {
      // Lỗi đã hiện tại chỗ: dòng sai tô đỏ, lỗi chung ở hộp đỏ phía trên nút
      return false;
    }
  };

  const save = async () => {
    if (await persist()) backToSteps();
  };

  const clearAll = () =>
    modal.confirm({
      title: t('conditions.clearTitle'),
      content: t('conditions.clearBody'),
      okText: t('conditions.clearAll'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        saveConditions
          .mutateAsync({ workflowId: workflow.id, stepId: step.id, conditions: [] })
          .then(() => setRows([]))
          .catch(() => {
            // Lỗi hiện ở hộp đỏ phía trên nút
          }),
    });

  const cancel = () => {
    if (isDirty) {
      setLeaveDialogOpen(true);
      return;
    }
    backToSteps();
  };

  const formNames = (forms.data ?? []).map((form) => form.formName).join(', ');
  const isFull = rows.length >= MAX_CONDITIONS;
  const addButton = (
    <Button icon={<PlusOutlined />} onClick={addRow} disabled={!hasForms || isFull}>
      {t('conditions.add')}
    </Button>
  );
  // Nút khoá luôn kèm lý do: chưa có mẫu đơn để lấy trường, hoặc đã đủ số điều kiện tối đa
  let addControl = addButton;
  if (!hasForms) addControl = <DisabledReason reason={t('conditions.needForm')}>{addButton}</DisabledReason>;
  else if (isFull) addControl = <DisabledReason reason={t('conditions.limitReached', { max: MAX_CONDITIONS })}>{addButton}</DisabledReason>;

  return (
    <Flex vertical gap={token.marginLG}>
      {hasForms ? null : (
        <div data-testid="conditions-no-forms">
          <ConditionSetupGuide workflow={workflow} />
        </div>
      )}
      <SectionCard>
        <Flex vertical gap={token.margin}>
          <Typography.Text>
            <Trans t={t} i18nKey="conditions.intro" values={{ name: step.stepName }} components={RICH} />
          </Typography.Text>
          {rows.length === 0 ? (
            <Alert type="info" message={<Trans t={t} i18nKey="conditions.empty" components={RICH} />} />
          ) : null}
          {rows.map((row, index) => {
            const field = fieldOf(row.fieldKey);
            const isMissingField = row.fieldKey !== null && field === null;
            const hasError = rowErrors.has(index) || (submitted && !isComplete(row)) || isMissingField;
            const fieldOptions = fields.map((item) => ({ value: item.fieldKey, label: `${item.fieldLabel} (${item.fieldKey})` }));
            if (isMissingField && row.fieldKey) fieldOptions.push({ value: row.fieldKey, label: row.fieldKey });
            return (
              <Flex key={row.key} vertical gap={token.marginXS}>
                {index > 0 ? (
                  <Flex align="center" gap={token.marginSM}>
                    <Typography.Text type="secondary">{t('conditions.joinWith')}</Typography.Text>
                    <Radio.Group
                      size="small"
                      optionType="button"
                      value={row.logicOperator}
                      onChange={(event) => updateRow(row.key, { logicOperator: event.target.value as LogicOperator })}
                      options={LOGIC_OPERATORS.map((logic) => ({ value: logic, label: t(`logic.${logic}`) }))}
                      aria-label={t('conditions.joinLabel', { n: index + 1 })}
                    />
                  </Flex>
                ) : null}
                <Card
                  size="small"
                  data-testid="condition-row"
                  style={{ borderColor: hasError ? token.colorError : undefined, background: isMissingField ? token.colorErrorBg : undefined }}
                >
                  <Row gutter={token.marginSM} align="middle">
                    <Col flex="32px">
                      <Typography.Text strong>{index + 1}</Typography.Text>
                    </Col>
                    <Col flex="1 1 220px">
                      <Select<string>
                        showSearch
                        optionFilterProp="label"
                        style={{ width: '100%' }}
                        disabled={!hasForms}
                        aria-label={t('conditions.fieldOf', { n: index + 1 })}
                        placeholder={t('conditions.fieldPlaceholder')}
                        options={fieldOptions}
                        value={row.fieldKey ?? undefined}
                        onChange={(fieldKey) => changeField(row, fieldKey)}
                      />
                    </Col>
                    <Col flex="0 1 200px">
                      <Select<ConditionOperator>
                        style={{ width: '100%' }}
                        disabled={field === null}
                        aria-label={t('conditions.operatorOf', { n: index + 1 })}
                        placeholder={t('conditions.operatorPlaceholder')}
                        options={(field?.operators ?? []).map((operator) => ({ value: operator, label: t(`operator.${operator}`) }))}
                        value={row.operator ?? undefined}
                        onChange={(operator) => updateRow(row.key, { operator })}
                      />
                    </Col>
                    <Col flex="1 1 220px">
                      <ConditionValueInput
                        fieldType={field?.fieldType ?? null}
                        options={field?.options ?? []}
                        operator={row.operator}
                        value={row.value}
                        onChange={(value) => updateRow(row.key, { value })}
                        ariaLabel={t('conditions.valueOf', { n: index + 1 })}
                        invalid={rowErrors.has(index)}
                      />
                    </Col>
                    <Col flex="32px">
                      <Button type="text" danger icon={<DeleteOutlined />} aria-label={t('conditions.removeRow', { n: index + 1 })} onClick={() => removeRow(row.key)} />
                    </Col>
                  </Row>
                  {isMissingField ? (
                    <Typography.Text type="danger">{t('conditions.missingField', { code: row.fieldKey })}</Typography.Text>
                  ) : null}
                  {!isMissingField && submitted && !isComplete(row) ? <Typography.Text type="danger">{t('conditions.rowIncomplete')}</Typography.Text> : null}
                  {rowErrors.has(index) ? <Typography.Text type="danger">{t('conditions.invalidValue')}</Typography.Text> : null}
                </Card>
              </Flex>
            );
          })}
          {rows.length >= 2 ? <Typography.Text type="secondary">{t('conditions.orderNote')}</Typography.Text> : null}
          <Flex gap={token.marginSM} align="center" wrap>
            {addControl}
            {rows.length > 0 && step.conditions.length > 0 ? (
              <Button danger onClick={clearAll}>
                {t('conditions.clearAll')}
              </Button>
            ) : null}
          </Flex>
          {hasForms ? <Typography.Text type="secondary">{t('conditions.fieldsNote', { forms: formNames })}</Typography.Text> : null}
        </Flex>
      </SectionCard>

      {hasForms ? (
        <ConditionTester workflowId={workflow.id} stepId={step.id} stepOrder={step.stepOrder} conditions={toConditions(rows)} fields={fields} />
      ) : null}

      {rowErrors.size > 0 ? null : <FormErrorAlert error={saveConditions.error} />}
      <FormActions>
        <Button onClick={cancel}>{t('common:action.cancel')}</Button>
        <Button type="primary" loading={saveConditions.isPending} onClick={() => void save()} disabled={!hasForms}>
          {t('conditions.save')}
        </Button>
      </FormActions>
      <UnsavedChangesDialog
        open={leaveDialogOpen}
        saving={saveConditions.isPending}
        onSaveAndLeave={() => {
          setLeaveDialogOpen(false);
          void save();
        }}
        onLeave={backToSteps}
        onStay={() => setLeaveDialogOpen(false)}
      />
    </Flex>
  );
}

/** Trang điều kiện áp dụng của một bước. */
export function StepConditionPage() {
  const { t } = useTranslation('e_workflow');
  const params = useParams<{ workflowId: string; stepId: string }>();
  const workflowId = parseId(params.workflowId);
  const stepId = parseId(params.stepId);
  const workflowQuery = useWorkflow(workflowId);
  const fieldsQuery = useConditionFields(workflowId ?? 0);
  const workflow = workflowQuery.data;
  const step = workflow?.steps.find((candidate) => candidate.id === stepId);

  let content;
  if (workflowQuery.isLoading || fieldsQuery.isLoading) {
    content = <Skeleton active paragraph={{ rows: 8 }} />;
  } else if (workflowQuery.error || fieldsQuery.error || !workflow || !step) {
    content = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else {
    content = <ConditionEditor key={step.id} workflow={workflow} step={step} fields={fieldsQuery.data ?? []} />;
  }

  const title = step ? t('conditions.title', { name: step.stepName }) : t('screens.SCR-48');
  return (
    <PageContainer>
      <PageHeader title={title} breadcrumb={[{ title: t('screens.SCR-45') }, { title: workflow?.workflowName ?? '' }, { title }]} />
      {content}
    </PageContainer>
  );
}
