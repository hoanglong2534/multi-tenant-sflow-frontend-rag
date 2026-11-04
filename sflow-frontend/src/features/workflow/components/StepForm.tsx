/**
 * Biểu mẫu cấu hình một bước: tên, mã, loại bước · cách xác định nhóm người xử lý kèm ô phụ (bậc, người, vai trò, bộ phận)
 * và khối xem trước nhóm ứng viên · luật chọn khi nhóm có thể nhiều người (không chọn sẵn, không có luật mặc định) · người
 * dự phòng, thời hạn. Hai câu hỏi tách bạch: "giải ra ai" và "chọn ai trong số đó". Lưu thân bước rồi lưu luật chọn.
 */
import { Alert, Button, Col, Flex, Form, Input, InputNumber, Radio, Row, Select, theme, TreeSelect, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { UserPicker } from '@/components/form/UserPicker';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';
import { SectionCard } from '@/components/page/SectionCard';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useDirectoryDepartmentTree, useDirectoryPositions, useDirectoryRoles } from '@/lib/directory/orgDirectoryQueries';
import { APPROVER_TYPES, ASSIGNMENT_RULE_TYPES, STEP_TYPES, type ApproverType, type AssignmentRuleType, type StepType } from '@/types/enums';
import { suggestCode } from '@/utils/text/suggest';

import { useSaveStep, useSetAssignmentRule } from '../api/workflowQueries';
import type { StepInput, WorkflowStep } from '../types/workflow';
import { mayResolveMany } from '../utils/stepSummary';

import { CandidatePreviewCard } from './CandidatePreviewCard';

const CODE_PATTERN = /^[A-Z0-9_]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 2;
const NAME_MAX = 150;
const RANK_MIN = 1;
const RANK_MAX = 99;
const DEFAULT_RANK = 2;
const SLA_MIN = 1;
const SLA_MAX = 8760;
const SUB_FIELD_WIDTH = 320;

/** Giá trị các ô của biểu mẫu bước. */
interface StepFormValues {
  /** Tên bước. */
  stepName: string;
  /** Mã bước. */
  stepCode: string;
  /** Bước duyệt hay bước thực hiện. */
  stepType: StepType;
  /** Cách xác định nhóm người xử lý. */
  approverType: ApproverType;
  /** Bậc chức danh khi xác định theo cấp bậc. */
  approverRankLevel: number | null;
  /** Người xử lý khi xác định là một người cụ thể. */
  approverUserId: number | null;
  /** Vai trò khi xác định theo vai trò. */
  approverRoleId: number | null;
  /** Bộ phận khi xác định theo bộ phận phụ trách. */
  handlingDepartmentId: number | null;
  /** Luật chọn một người khi nhóm có nhiều người; `null` = chưa chọn. */
  assignmentRuleType: AssignmentRuleType | null;
  /** Người nhận thay khi không giải ra ai; `null` = về quản trị doanh nghiệp. */
  fallbackUserId: number | null;
  /** Thời hạn xử lý, giờ; `null` = không đặt hạn. */
  slaHours: number | null;
}

/** Props của `StepForm`. */
interface StepFormProps {
  /** Quy trình chứa bước. */
  workflowId: number;
  /** Bước đang sửa; bỏ trống = thêm bước mới. */
  step?: WorkflowStep;
  /** Thứ tự bước mới sẽ nhận (cuối danh sách) khi thêm. */
  nextOrder: number;
  /** `true` khi được sửa thân bước. */
  canEditStep: boolean;
  /** `true` khi được đổi luật chọn. */
  canEditRule: boolean;
  /** Lưu xong. */
  onSaved: () => void;
  /** Rời trang (Huỷ). */
  onLeave: () => void;
  /** Mở trang điều kiện áp dụng của bước (chỉ khi sửa). */
  onOpenConditions?: () => void;
}

/** Câu báo của một mã thông báo dạng chữ thường (bỏ thẻ in đậm) — để hiện dưới ô. */
function plainMessage(t: TFunction, code: string, params: Record<string, unknown> = {}): string {
  const text = t(`common:msg.${code}`, { ...params, interpolation: { escapeValue: false } });
  return text.replace(/<\/?[bi]>/g, '');
}

/** Giá trị ban đầu: rỗng với bước mới, như cũ khi sửa. */
function initialValuesOf(step: WorkflowStep | undefined): StepFormValues {
  if (!step) {
    return {
      stepName: '',
      stepCode: '',
      stepType: 'APPROVAL',
      approverType: 'DEPARTMENT_MANAGER',
      approverRankLevel: DEFAULT_RANK,
      approverUserId: null,
      approverRoleId: null,
      handlingDepartmentId: null,
      assignmentRuleType: null,
      fallbackUserId: null,
      slaHours: null,
    };
  }
  return {
    stepName: step.stepName,
    stepCode: step.stepCode,
    stepType: step.stepType,
    approverType: step.approverType,
    approverRankLevel: step.approverRankLevel ?? DEFAULT_RANK,
    approverUserId: step.approverUser?.id ?? null,
    approverRoleId: step.approverRole?.id ?? null,
    handlingDepartmentId: step.handlingDepartment?.id ?? null,
    assignmentRuleType: step.assignmentRuleType,
    fallbackUserId: step.fallbackUser?.id ?? null,
    slaHours: step.slaHours,
  };
}

/** Đổi giá trị biểu mẫu thành thân bước gửi lên — chỉ giữ ô phụ đúng với cách xác định người xử lý. */
function toStepInput(values: StepFormValues): StepInput {
  const type = values.approverType;
  return {
    stepName: values.stepName.trim(),
    stepCode: values.stepCode.trim(),
    stepType: values.stepType,
    approverType: type,
    approverRankLevel: type === 'RANK_THRESHOLD' ? values.approverRankLevel : null,
    approverUserId: type === 'SPECIFIC_USER' ? values.approverUserId : null,
    approverRoleId: type === 'SPECIFIC_ROLE' ? values.approverRoleId : null,
    handlingDepartmentId: type === 'DEPARTMENT_POOL' ? values.handlingDepartmentId : null,
    fallbackUserId: values.fallbackUserId ?? null,
    slaHours: values.slaHours ?? null,
  };
}

/** Ô phụ của cách xác định người xử lý đang chọn: bậc, người, vai trò hoặc bộ phận. */
function ApproverSubField({ approverType, step, readOnly }: { approverType: ApproverType; step?: WorkflowStep; readOnly: boolean }) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const screenPath = useTenantScreenPath();
  const roles = useDirectoryRoles();
  const departments = useDirectoryDepartmentTree();
  const positions = useDirectoryPositions();

  if (approverType === 'RANK_THRESHOLD') {
    const noPositions = positions.data?.length === 0;
    return (
      <Form.Item
        name="approverRankLevel"
        label={t('step.rankLevel')}
        extra={
          noPositions ? (
            <span>
              {t('step.noPositions')} <TransitionLink to={screenPath('SCR-32')}>{t('step.positionsLink')}</TransitionLink>
            </span>
          ) : (
            t('step.rankHint')
          )
        }
        rules={[{ required: true, type: 'integer', min: RANK_MIN, max: RANK_MAX, message: t('step.rankRequired') }]}
      >
        <InputNumber min={RANK_MIN} max={RANK_MAX} precision={0} disabled={readOnly} style={{ width: 120 }} />
      </Form.Item>
    );
  }
  if (approverType === 'SPECIFIC_USER') {
    return (
      <Form.Item
        name="approverUserId"
        label={t('step.user')}
        rules={[{ required: true, message: plainMessage(t, 'MSG-94') }]}
        getValueFromEvent={(userId: number | undefined) => userId ?? null}
      >
        <UserPickerField selectedLabel={step?.approverUser?.name} placeholder={t('step.userPlaceholder')} disabled={readOnly} />
      </Form.Item>
    );
  }
  if (approverType === 'SPECIFIC_ROLE') {
    const options = (roles.data ?? []).map((role) => ({ value: role.id, label: role.roleName }));
    if (step?.approverRole && !options.some((option) => option.value === step.approverRole?.id)) {
      options.unshift({ value: step.approverRole.id, label: step.approverRole.name });
    }
    return (
      <Form.Item name="approverRoleId" label={t('step.role')} rules={[{ required: true, message: t('step.roleRequired') }]}>
        <Select<number> showSearch optionFilterProp="label" options={options} loading={roles.isLoading} disabled={readOnly} style={{ width: SUB_FIELD_WIDTH }} />
      </Form.Item>
    );
  }
  if (approverType === 'DEPARTMENT_POOL') {
    const tree = departments.data ?? [];
    const noDepartments = departments.isSuccess && tree.length === 0;
    return (
      <Form.Item
        name="handlingDepartmentId"
        label={t('step.department')}
        rules={[{ required: true, message: t('step.departmentRequired') }]}
        extra={
          noDepartments ? (
            <span>
              {t('step.noDepartments')} <TransitionLink to={screenPath('SCR-31')}>{t('step.departmentsLink')}</TransitionLink>
            </span>
          ) : undefined
        }
      >
        <TreeSelect<number> {...DEPARTMENT_TREE_POPUP}
          showSearch
          treeNodeFilterProp="title"
          treeDefaultExpandAll
          treeData={toDepartmentOptions(tree)}
          loading={departments.isLoading}
          disabled={readOnly}
          style={{ width: SUB_FIELD_WIDTH }}
        />
      </Form.Item>
    );
  }
  return null;
}

/** `UserPicker` trong Form.Item: antd truyền `value`, `onChange`, `id` vào; `null` đổi thành rỗng cho ô chọn. */
function UserPickerField({
  id,
  value,
  onChange,
  selectedLabel,
  placeholder,
  disabled,
}: {
  id?: string;
  value?: number | null;
  onChange?: (userId: number | undefined) => void;
  selectedLabel?: string;
  placeholder: string;
  disabled: boolean;
}) {
  if (disabled) {
    return <Input value={selectedLabel ?? ''} disabled style={{ width: SUB_FIELD_WIDTH }} />;
  }
  return <UserPicker id={id} value={value ?? undefined} onChange={(userId) => onChange?.(userId)} selectedLabel={selectedLabel} placeholder={placeholder} width={SUB_FIELD_WIDTH} />;
}

/** Biểu mẫu cấu hình một bước của quy trình. */
export function StepForm({ workflowId, step, nextOrder, canEditStep, canEditRule, onSaved, onLeave, onOpenConditions }: StepFormProps) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { token } = theme.useToken();
  const [form] = Form.useForm<StepFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const saveStep = useSaveStep();
  const setRule = useSetAssignmentRule();
  const isEditing = step !== undefined;
  const readOnly = !canEditStep;
  // Mã chỉ tự gợi ý theo tên khi thêm bước và người dùng chưa tự sửa ô mã
  const [codeTouched, setCodeTouched] = useState(isEditing);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const initialValues = initialValuesOf(step);
  const approverType = Form.useWatch('approverType', form) ?? initialValues.approverType;
  const draft = {
    approverType,
    approverRankLevel: Form.useWatch('approverRankLevel', form) ?? null,
    approverUserId: Form.useWatch('approverUserId', form) ?? null,
    approverRoleId: Form.useWatch('approverRoleId', form) ?? null,
    handlingDepartmentId: Form.useWatch('handlingDepartmentId', form) ?? null,
  };
  const stepName = Form.useWatch('stepName', form) ?? initialValues.stepName;
  const stepType = Form.useWatch('stepType', form) ?? initialValues.stepType;
  const ruleRequired = mayResolveMany(approverType);
  const saving = saveStep.isPending || setRule.isPending;
  const saveError = saveStep.error ?? setRule.error;

  /** Lưu: thân bước (khi được sửa) rồi luật chọn (khi được đổi luật). Trả `true` khi lưu xong. */
  const persist = async (values: StepFormValues): Promise<boolean> => {
    try {
      if (canEditStep) {
        await saveStep.mutateAsync({
          workflowId,
          stepId: step?.id ?? null,
          input: toStepInput(values),
          rule: canEditRule ? (values.assignmentRuleType ?? null) : undefined,
        });
      } else if (canEditRule && step) {
        await setRule.mutateAsync({ workflowId, stepId: step.id, rule: values.assignmentRuleType ?? null });
      }
      return true;
    } catch (error) {
      applyFieldErrors(error);
      return false;
    }
  };

  const submit = async (values: StepFormValues) => {
    if (await persist(values)) onSaved();
  };

  const cancel = () => {
    if (form.isFieldsTouched()) {
      setLeaveDialogOpen(true);
      return;
    }
    onLeave();
  };

  const saveFromDialog = async () => {
    try {
      const values = await form.validateFields();
      if (await persist(values)) onSaved();
    } catch {
      // Ô còn lỗi — đóng hộp hỏi để người dùng sửa ngay trên biểu mẫu
      setLeaveDialogOpen(false);
    }
  };

  // Chưa chọn luật mà nhóm có thể nhiều người → báo đúng câu "phải chọn luật chọn" dưới ô
  const ruleRules = ruleRequired && canEditRule ? [{ required: true, message: plainMessage(t, 'MSG-93', { tenBuoc: stepName || '…' }) }] : [];

  return (
    <Form<StepFormValues>
      form={form}
      layout="vertical"
      initialValues={initialValues}
      onFinish={(values) => void submit(values)}
      onValuesChange={(changed: Partial<StepFormValues>) => {
        if (changed.stepCode !== undefined) setCodeTouched(true);
        if (changed.stepName !== undefined && !codeTouched) form.setFieldValue('stepCode', suggestCode(changed.stepName));
      }}
    >
      <Flex vertical gap={token.marginLG}>
        {readOnly ? <Alert type="info" showIcon message={canEditRule ? t('step.ruleOnlyBanner') : t('step.readOnlyBanner')} /> : null}

        <SectionCard title={t('step.basicSection')}>
          <Row gutter={token.marginLG}>
            <Col xs={24} md={12}>
              <Form.Item
                name="stepName"
                label={t('step.name')}
                extra={t('step.nameHint')}
                rules={[
                  { required: true, whitespace: true, message: t('step.nameRequired') },
                  { min: NAME_MIN, max: NAME_MAX, message: t('step.nameLength', { min: NAME_MIN, max: NAME_MAX }) },
                ]}
              >
                <Input maxLength={NAME_MAX} disabled={readOnly} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="stepCode"
                label={t('step.code')}
                extra={isEditing ? t('step.codeLocked') : t('step.codeHint')}
                normalize={(value: string) => value.toUpperCase()}
                rules={[
                  { required: true, message: t('step.codeRequired') },
                  { min: CODE_MIN, max: CODE_MAX, message: t('step.codeLength', { min: CODE_MIN, max: CODE_MAX }) },
                  { pattern: CODE_PATTERN, message: t('step.codePattern') },
                ]}
              >
                <Input maxLength={CODE_MAX} disabled={readOnly || isEditing} style={{ fontFamily: token.fontFamilyCode }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={4}>
              <Form.Item label={t('step.order')} extra={t('step.orderHint')}>
                <Typography.Text strong data-testid="step-order">
                  {step?.stepOrder ?? nextOrder}
                </Typography.Text>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="stepType" label={t('step.type')} extra={t(`stepTypeHint.${stepType}`)}>
            <Radio.Group disabled={readOnly} options={STEP_TYPES.map((type) => ({ value: type, label: t(`stepType.${type}`) }))} />
          </Form.Item>
        </SectionCard>

        <SectionCard title={t('step.approverSection')}>
          <Row gutter={token.marginLG}>
            <Col xs={24} lg={13}>
              <Form.Item name="approverType" label={t('step.approverQuestion')}>
                <Radio.Group disabled={readOnly}>
                  <Flex vertical gap={token.marginXS}>
                    {APPROVER_TYPES.map((type) => (
                      <Radio key={type} value={type}>
                        {t(`approverType.${type}`)}
                      </Radio>
                    ))}
                  </Flex>
                </Radio.Group>
              </Form.Item>
              <ApproverSubField approverType={approverType} step={step} readOnly={readOnly} />
            </Col>
            <Col xs={24} lg={11}>
              {canEditStep ? <CandidatePreviewCard workflowId={workflowId} draft={draft} /> : null}
            </Col>
          </Row>
        </SectionCard>

        <SectionCard title={t('step.ruleSection')}>
          <Form.Item
            name="assignmentRuleType"
            label={t('step.ruleQuestion')}
            rules={ruleRules}
          >
            {/* Mô tả luôn hiện dưới từng cách — người dùng so được bốn cách trước khi chọn, không phải bấm thử từng cái.
                Cách tìm người luôn ra đúng một người thì không cần chọn nên khoá cả nhóm, câu bên dưới nói vì sao */}
            <Radio.Group disabled={!canEditRule || !ruleRequired}>
              <Flex vertical gap={token.marginXS}>
                {ASSIGNMENT_RULE_TYPES.map((rule) => (
                  <Radio key={rule} value={rule}>
                    <Flex vertical>
                      <span>{t(`rule.${rule}`)}</span>
                      <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                        {t(`ruleDescription.${rule}`)}
                      </Typography.Text>
                    </Flex>
                  </Radio>
                ))}
              </Flex>
            </Radio.Group>
          </Form.Item>
          <Typography.Text type="secondary" data-testid="rule-note">
            {ruleRequired ? t('step.ruleRequiredNote') : t('step.ruleOptionalNote')}
          </Typography.Text>
          {canEditRule ? null : (
            <Typography.Paragraph type="secondary" style={{ marginTop: token.marginXS, marginBottom: 0 }}>
              {t('step.ruleReadOnly')}
            </Typography.Paragraph>
          )}
        </SectionCard>

        <SectionCard title={t('step.fallbackSection')}>
          <Row gutter={token.marginLG}>
            <Col xs={24} md={14}>
              <Form.Item name="fallbackUserId" label={t('step.fallback')} extra={t('step.fallbackHint')} getValueFromEvent={(userId: number | undefined) => userId ?? null}>
                <UserPickerField selectedLabel={step?.fallbackUser?.name} placeholder={t('step.fallbackPlaceholder')} disabled={readOnly} />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item
                name="slaHours"
                label={t('step.sla')}
                extra={t('step.slaHint')}
                rules={[{ type: 'integer', min: SLA_MIN, max: SLA_MAX, message: t('step.slaRange') }]}
              >
                <InputNumber min={SLA_MIN} max={SLA_MAX} precision={0} suffix={t('step.slaSuffix')} disabled={readOnly} style={{ width: 200 }} />
              </Form.Item>
            </Col>
          </Row>
        </SectionCard>

        <FormErrorAlert error={saveError} />
        <FormActions>
          {isEditing && onOpenConditions && canEditStep ? <Button onClick={onOpenConditions}>{t('step.conditions')}</Button> : null}
          {!isEditing && canEditStep ? (
            <DisabledReason reason={t('step.conditionsAfterSave')}>
              <Button disabled>{t('step.conditions')}</Button>
            </DisabledReason>
          ) : null}
          <Button onClick={cancel}>{readOnly && !canEditRule ? t('step.back') : t('common:action.cancel')}</Button>
          {canEditStep || (canEditRule && isEditing) ? (
            <Button type="primary" htmlType="submit" loading={saving}>
              {t('step.save')}
            </Button>
          ) : null}
        </FormActions>
      </Flex>
      <UnsavedChangesDialog open={leaveDialogOpen} saving={saving} onSaveAndLeave={() => void saveFromDialog()} onLeave={onLeave} onStay={() => setLeaveDialogOpen(false)} />
    </Form>
  );
}
