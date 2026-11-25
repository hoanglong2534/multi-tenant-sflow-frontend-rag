/**
 * Trang Thông tin chung mẫu đơn (tạo mới hoặc sửa): mã (là phần đầu của mã đơn, không sửa sau khi lưu), tên, mô tả, lĩnh
 * vực, loại mẫu đơn và quy trình áp dụng. Chọn quy trình thì đối chiếu ngay điều kiện của quy trình với trường của mẫu đơn —
 * thiếu trường vẫn lưu được nhưng chưa xuất bản được. Sửa mẫu đơn đang dùng thì máy chủ tạo bản nháp phiên bản mới và trang
 * chuyển sang bản nháp đó. Dữ liệu lấy qua hook ở formQueries.ts.
 */
import { InfoCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Col, Flex, Form, Input, List, Radio, Row, Select, Space, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { PageContainer } from '@/components/page/PageContainer';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { usePublishedWorkflows } from '@/lib/directory/workflowDirectoryQueries';
import { FORM_TYPES, type FormType } from '@/types/enums';
import { parseId } from '@/utils/route/parseId';

import { useFormCategories, useFormTemplate, useSaveFormGeneral, useWorkflowCheck } from '../api/formQueries';
import { FormEditorHeader, type FormEditorStep } from '../components/FormEditorHeader';
import { PublishFormModal } from '../components/PublishFormModal';
import type { FormDetail, FormGeneralInput, MissingCondition } from '../types/form';
import { conditionText } from '../utils/conditionText';
import { announceDraftCreated } from '../utils/draftNotice';
import { isOldVersion } from '../utils/formStatus';

const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const CODE_MIN = 2;
const CODE_MAX = 30;
const NAME_MIN = 3;
const NAME_MAX = 200;
const DESCRIPTION_MAX = 500;
/** Số thứ tự minh hoạ trong câu xem trước mã đơn. */
const SAMPLE_SEQUENCE = '0001';

/** Giá trị các ô của biểu mẫu thông tin chung. */
interface GeneralValues {
  /** Mã mẫu đơn — thành phần đầu của mã đơn. */
  formCode: string;
  /** Tên mẫu đơn. */
  formName: string;
  /** Mô tả ngắn. */
  description: string;
  /** Lĩnh vực; `null` = chưa phân loại. */
  categoryId: number | null;
  /** Loại mẫu đơn. */
  formType: FormType;
  /** Quy trình áp dụng; `null` = chưa gán. */
  workflowId: number | null;
}


/** Tháng hiện tại dạng `yyyyMM` — dùng trong câu xem trước mã đơn. */
function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Giá trị ban đầu của biểu mẫu từ phiên bản đang sửa (hoặc rỗng khi tạo mới). */
function toValues(form: FormDetail | undefined): GeneralValues {
  return {
    formCode: form?.formCode ?? '',
    formName: form?.formName ?? '',
    description: form?.description ?? '',
    categoryId: form?.category?.id ?? null,
    formType: form?.formType ?? 'APPROVAL',
    workflowId: form?.workflow?.id ?? null,
  };
}

/** Danh sách điều kiện của quy trình không giải được với mẫu đơn này. */
function MissingConditionList({ items }: { items: MissingCondition[] }) {
  const { t } = useTranslation('d_form');
  return (
    <List
      size="small"
      dataSource={items}
      renderItem={(item) => (
        <List.Item data-testid="missing-condition">
          {t('general.missingCondition', { step: item.stepOrder, stepName: item.stepName, condition: conditionText(item.condition, t), field: item.fieldKey })}
        </List.Item>
      )}
    />
  );
}

/** Khối kết quả đối chiếu quy trình đang chọn với trường của mẫu đơn. */
function WorkflowCheckResult({ formId, workflowId, workflowName }: { formId: number | null; workflowId: number | null; workflowName: string }) {
  const { t } = useTranslation('d_form');
  const check = useWorkflowCheck(formId, workflowId);
  if (workflowId === null) return null;
  if (formId === null) return <Alert type="info" showIcon message={t('general.checkAfterBuild')} />;
  if (check.isLoading || !check.data) return null;
  if (check.data.resolvable) return <Alert type="success" showIcon data-testid="workflow-check-ok" message={t('general.checkOk')} />;
  return (
    <Alert
      type="warning"
      showIcon
      data-testid="workflow-check-missing"
      message={<MessageText code="MSG-87" params={{ ten: workflowName }} />}
      description={
        <Flex vertical>
          <MissingConditionList items={check.data.missing} />
          <Typography.Text type="secondary">{t('general.checkBlocksPublish')}</Typography.Text>
        </Flex>
      }
    />
  );
}

/** Biểu mẫu thông tin chung — tách khỏi trang để dựng lại giá trị ban đầu khi chuyển sang bản nháp mới. */
function GeneralForm({ form: detail }: { form: FormDetail | undefined }) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [form] = Form.useForm<GeneralValues>();
  const [searchParams] = useSearchParams();
  const applyFieldErrors = useServerFieldErrors(form);
  const save = useSaveFormGeneral();
  const categories = useFormCategories();
  const canCreate = usePermission('FORM_CREATE');
  const canEdit = usePermission('FORM_EDIT');
  const canPublish = usePermission('FORM_PUBLISH');
  const canEditCategories = usePermission('CATEGORY_EDIT');
  const canEditWorkflows = usePermission('WORKFLOW_EDIT');
  const canViewWorkflows = usePermission('WORKFLOW_VIEW');
  const isCreate = detail === undefined;
  // Mở từ trang điều kiện của một quy trình ("Tạo mẫu đơn dùng quy trình này") thì chọn sẵn quy trình đó
  const presetWorkflowId = isCreate ? parseId(searchParams.get('workflowId') ?? undefined) : null;
  // Bản cũ chỉ xem: sửa và lưu ở đây sẽ ghi đè bản nháp bằng cấu trúc cũ mà không qua bước Khôi phục có hỏi xác nhận
  const isReadOnlyVersion = detail !== undefined && isOldVersion(detail);
  const canSave = (isCreate ? canCreate : canEdit) && !isReadOnlyVersion;
  // Chỉ người sửa được và xem được quy trình mới cần danh sách cho ô chọn; người chỉ xem đọc tên quy trình ở chi tiết mẫu đơn
  const workflows = usePublishedWorkflows(canSave && canViewWorkflows);
  const [dirty, setDirty] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const formCode = Form.useWatch('formCode', form) ?? detail?.formCode ?? '';
  const workflowId = Form.useWatch('workflowId', form) ?? null;

  const workflowOptions = (workflows.data ?? []).map((workflow) => ({
    value: workflow.id,
    label: t('general.workflowOption', { name: workflow.workflowName, n: workflow.stepCount }),
  }));
  // Quy trình đang gán không có trong danh sách: danh sách không tải (người chỉ xem), hoặc quy trình đã ngừng dùng — vẫn hiện
  // tên theo chi tiết mẫu đơn, chỉ ghi "đã lưu trữ" khi quy trình thật sự không còn đang dùng
  const assigned = detail?.workflow;
  if (assigned && !workflowOptions.some((option) => option.value === assigned.id)) {
    const label =
      assigned.status === 'PUBLISHED'
        ? t('general.workflowOption', { name: assigned.workflowName, n: assigned.stepCount })
        : t('general.workflowInactive', { name: assigned.workflowName });
    workflowOptions.push({ value: assigned.id, label });
  }
  const selectedWorkflowName = workflowOptions.find((option) => option.value === workflowId)?.label ?? '';

  /** Lưu; trả khoá phiên bản nhận thay đổi, `null` khi lỗi. */
  const persist = async (values: GeneralValues): Promise<number | null> => {
    const input: FormGeneralInput = {
      formCode: values.formCode.trim(),
      formName: values.formName.trim(),
      description: values.description.trim() || null,
      categoryId: values.categoryId ?? null,
      formType: values.formType,
      workflowId: values.workflowId ?? null,
    };
    try {
      const saved = await save.mutateAsync({ id: detail?.id ?? null, input });
      setDirty(false);
      announceDraftCreated(saved, t);
      return saved.id;
    } catch (error) {
      applyFieldErrors(error);
      return null;
    }
  };

  const submit = async (values: GeneralValues) => {
    const savedId = await persist(values);
    if (savedId === null) return;
    // Tạo mới → sang dựng bố cục; sửa bản đang dùng → máy chủ trả bản nháp mới, chuyển địa chỉ sang bản đó
    if (isCreate) navigate(screenPath('SCR-42', { formId: savedId }));
    else if (detail && savedId !== detail.id) navigate(screenPath('SCR-41', { formId: savedId }), { replace: true });
  };

  /** Rời trang: còn thay đổi chưa lưu thì hỏi trước. */
  const leaveTo = (target: string) => {
    if (dirty) setLeaveTarget(target);
    else navigate(target);
  };

  const goToStep = (step: FormEditorStep) => {
    if (!detail) return;
    if (step === 'publish') setPublishOpen(true);
    if (step === 'builder') leaveTo(screenPath('SCR-42', { formId: detail.id }));
    if (step === 'preview') leaveTo(screenPath('SCR-43', { formId: detail.id }));
  };

  const saveAndLeave = async () => {
    const values = await form.validateFields().catch(() => null);
    if (!values || leaveTarget === null) return;
    const savedId = await persist(values);
    if (savedId !== null) navigate(leaveTarget);
  };

  const categoryEmpty = categories.data?.length === 0;
  const workflowEmpty = workflows.data?.length === 0;

  return (
    <>
      <FormEditorHeader form={detail} current="general" onStepClick={goToStep} canPublish={canPublish} />
      <SectionCard>
        <FormErrorAlert error={save.error} />
        <Form<GeneralValues>
          form={form}
          layout="vertical"
          initialValues={presetWorkflowId === null ? toValues(detail) : { ...toValues(detail), workflowId: presetWorkflowId }}
          disabled={!canSave}
          onValuesChange={() => setDirty(true)}
          onFinish={(values) => void submit(values)}
        >
          <Row gutter={token.marginLG}>
            <Col xs={24} lg={10}>
              <Form.Item
                name="formCode"
                label={t('general.code')}
                extra={t('general.codePreview', { example: `${formCode || 'MA'}-${currentPeriod()}-${SAMPLE_SEQUENCE}` })}
                rules={[
                  { required: true, message: t('general.codeRequired') },
                  { pattern: CODE_PATTERN, message: t('general.codePattern') },
                  { min: CODE_MIN, max: CODE_MAX, message: t('general.codeLength', { min: CODE_MIN, max: CODE_MAX }) },
                ]}
              >
                <Input maxLength={CODE_MAX} disabled={!isCreate || !canSave} style={{ textTransform: 'uppercase' }} />
              </Form.Item>
            </Col>
            <Col xs={24} lg={14}>
              <Form.Item
                name="formName"
                label={t('general.name')}
                rules={[
                  { required: true, whitespace: true, message: t('general.nameRequired') },
                  { min: NAME_MIN, max: NAME_MAX, message: t('general.nameLength', { min: NAME_MIN, max: NAME_MAX }) },
                ]}
              >
                <Input maxLength={NAME_MAX} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label={t('general.descriptionLabel')} extra={t('general.descriptionHint')} rules={[{ max: DESCRIPTION_MAX }]}>
            <Input.TextArea maxLength={DESCRIPTION_MAX} autoSize={{ minRows: 2 }} showCount />
          </Form.Item>
          <Row gutter={token.marginLG}>
            <Col xs={24} lg={10}>
              <Form.Item
                name="categoryId"
                label={t('general.category')}
                extra={
                  categoryEmpty ? (
                    <Space size={4}>
                      {t('general.noCategories')}
                      {canEditCategories ? (
                        <Button type="link" size="small" disabled={false} style={{ padding: 0 }} onClick={() => leaveTo(screenPath('SCR-39'))}>
                          {t('general.openCategories')}
                        </Button>
                      ) : null}
                    </Space>
                  ) : undefined
                }
              >
                <Select<number>
                  allowClear
                  placeholder={t('list.uncategorized')}
                  loading={categories.isLoading}
                  options={(categories.data ?? []).map((category) => ({ value: category.id, label: category.categoryName }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} lg={14}>
              <Form.Item
                name="formType"
                label={t('general.formType')}
                required
                extra={
                  <Space size={4}>
                    <InfoCircleOutlined aria-hidden />
                    {t('general.formTypeHint')}
                  </Space>
                }
              >
                <Radio.Group options={FORM_TYPES.map((type) => ({ value: type, label: t(`formType.${type}`) }))} />
              </Form.Item>
            </Col>
          </Row>
          <Typography.Title level={5}>{t('general.workflowSection')}</Typography.Title>
          <Flex gap={token.marginSM} align="flex-start" wrap>
            <Form.Item
              name="workflowId"
              label={t('general.workflow')}
              style={{ flex: 1, minWidth: 320 }}
              extra={
                workflowEmpty ? (
                  <Space size={4}>
                    {t('general.noWorkflows')}
                    {canViewWorkflows ? (
                      <Button type="link" size="small" disabled={false} style={{ padding: 0 }} onClick={() => leaveTo(screenPath('SCR-45'))}>
                        {t('general.openWorkflows')}
                      </Button>
                    ) : null}
                  </Space>
                ) : undefined
              }
            >
              <Select<number> allowClear showSearch optionFilterProp="label" placeholder={t('general.workflowPlaceholder')} loading={workflows.isLoading} options={workflowOptions} />
            </Form.Item>
            <Space style={{ marginTop: 30 }}>
              {workflowId !== null && canViewWorkflows ? (
                <Button disabled={false} onClick={() => leaveTo(screenPath('SCR-49', { workflowId }))}>
                  {t('general.viewDiagram')}
                </Button>
              ) : null}
              {canEditWorkflows ? (
                <Button disabled={false} onClick={() => leaveTo(screenPath('SCR-46'))}>
                  {t('general.newWorkflow')}
                </Button>
              ) : null}
            </Space>
          </Flex>
          <WorkflowCheckResult formId={detail?.id ?? null} workflowId={workflowId} workflowName={selectedWorkflowName} />
          {detail?.workflow && detail.workflow.id === workflowId && canEditWorkflows && !isReadOnlyVersion ? (
            <Button
              type="link"
              disabled={false}
              data-testid="open-workflow-conditions"
              style={{ padding: 0, marginTop: token.marginXS }}
              onClick={() => leaveTo(screenPath('SCR-46', { workflowId: detail.workflow?.id ?? 0 }))}
            >
              {t('general.openWorkflowConditions', { name: detail.workflow.workflowName })}
            </Button>
          ) : null}
          <FormActions>
            <Button disabled={false} onClick={() => leaveTo(screenPath('SCR-40'))}>
              {t('common:action.cancel')}
            </Button>
            {detail ? (
              <Button disabled={false} onClick={() => goToStep('builder')}>
                {t('general.toBuilder')}
              </Button>
            ) : null}
            {canSave && (isCreate || dirty) ? (
              <Button type="primary" htmlType="submit" loading={save.isPending}>
                {t('common:action.save')}
              </Button>
            ) : null}
            {canSave && !isCreate && !dirty ? (
              <DisabledReason reason={t('general.nothingToSave')}>
                <Button type="primary" disabled>
                  {t('common:action.save')}
                </Button>
              </DisabledReason>
            ) : null}
          </FormActions>
        </Form>
      </SectionCard>
      <UnsavedChangesDialog
        open={leaveTarget !== null}
        saving={save.isPending}
        onSaveAndLeave={() => void saveAndLeave()}
        onLeave={() => {
          const target = leaveTarget;
          setLeaveTarget(null);
          if (target) navigate(target);
        }}
        onStay={() => setLeaveTarget(null)}
      />
      <PublishFormModal formId={publishOpen && detail ? detail.id : null} onClose={() => setPublishOpen(false)} />
    </>
  );
}

/** Trang thông tin chung của mẫu đơn — chế độ tạo (`forms/new`) hoặc sửa (`forms/:formId`). */
export function FormGeneralPage() {
  const { formId } = useParams<{ formId: string }>();
  const id = parseId(formId);
  const form = useFormTemplate(id);
  if (id === null) {
    return (
      <PageContainer>
        <GeneralForm form={undefined} />
      </PageContainer>
    );
  }
  return (
    <PageContainer>
      <QueryStateView isLoading={form.isLoading} error={form.error} onRetry={() => void form.refetch()}>
        {form.data ? <GeneralForm key={form.data.id} form={form.data} /> : null}
      </QueryStateView>
    </PageContainer>
  );
}
