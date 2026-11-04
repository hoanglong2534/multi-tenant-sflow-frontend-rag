/**
 * Trang Cấu hình quy trình — danh sách bước: khai chuỗi bước (tối đa 7) và sắp thứ tự bằng kéo thả. Các bước chạy nối tiếp;
 * rẽ nhánh thể hiện bằng điều kiện bỏ qua bước, trang không có chức năng tạo nhánh song song. Tên và mô tả sửa tại chỗ; dải
 * cảnh báo liệt kê mục còn thiếu để xuất bản. Khi chưa có quy trình (địa chỉ `workflows/new`) trang là biểu mẫu tạo mới,
 * `?copyFrom=` để nhân bản. Dữ liệu lấy qua hook ở workflowQueries.ts.
 */
import { Alert, App, Button, Flex, Skeleton, Space, theme, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { WORKFLOW_STATUS_TONE } from '@/components/status/statusTones';
import { isMsgCode } from '@/config/messages';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';

import { useDeleteStep, useReorderSteps, useUpdateWorkflow, useWorkflow, useWorkflowValidation } from '../api/workflowQueries';
import { PublishCheckModal } from '../components/PublishCheckModal';
import { StepList } from '../components/StepList';
import { ValidationBanner } from '../components/ValidationBanner';
import { WorkflowCreateForm } from '../components/WorkflowCreateForm';
import { MAX_STEPS, type WorkflowDetail, type WorkflowStep } from '../types/workflow';

const NAME_MIN = 3;
const NAME_MAX = 200;
const DESCRIPTION_MAX = 500;
/** Rich text của câu "đang được dùng". */
const RICH = { b: <strong /> };

/** Đọc số nguyên dương từ chuỗi; `null` khi không có hoặc sai. */
function parseId(value: string | null | undefined): number | null {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Sắp các bước theo thứ tự tạm khi đang lưu thứ tự mới; không có thứ tự tạm thì giữ nguyên. */
function orderSteps(steps: WorkflowStep[], pendingOrder: number[] | null): WorkflowStep[] {
  if (!pendingOrder) return steps;
  return pendingOrder.map((id) => steps.find((step) => step.id === id)).filter((step): step is WorkflowStep => step !== undefined);
}

/** Đầu trang của quy trình: tên và mô tả sửa tại chỗ, mã, trạng thái, số mẫu đơn đang dùng; nút sơ đồ và xuất bản. */
function WorkflowSummaryCard({ workflow, canEdit, actions }: { workflow: WorkflowDetail; canEdit: boolean; actions: ReactNode }) {
  const { t } = useTranslation('e_workflow');
  const { token } = theme.useToken();
  const notify = useNotify();
  const updateWorkflow = useUpdateWorkflow();

  const saveName = (value: string) => {
    const workflowName = value.trim();
    if (workflowName === workflow.workflowName) return;
    if (workflowName.length < NAME_MIN || workflowName.length > NAME_MAX) {
      notify.show({ code: 'MSG-58', params: { n: 1 } });
      return;
    }
    updateWorkflow.mutate({ id: workflow.id, input: { workflowName, description: workflow.description } });
  };

  const saveDescription = (value: string) => {
    const description = value.trim() || null;
    if (description === workflow.description) return;
    updateWorkflow.mutate({ id: workflow.id, input: { workflowName: workflow.workflowName, description } });
  };

  return (
    <SectionCard>
      <Flex vertical gap={token.marginXS}>
        <Flex align="center" gap={token.marginSM} wrap>
          <Typography.Title
            level={4}
            style={{ margin: 0 }}
            editable={canEdit ? { onChange: saveName, maxLength: NAME_MAX, tooltip: t('editor.editName'), text: workflow.workflowName, triggerType: ['icon', 'text'] } : false}
          >
            {workflow.workflowName}
          </Typography.Title>
          <StatusTag tone={WORKFLOW_STATUS_TONE[workflow.status]}>{t(`status.${workflow.status}`)}</StatusTag>
          <span style={{ marginInlineStart: 'auto' }}>{actions}</span>
        </Flex>
        <Typography.Text type="secondary">
          {t('editor.meta', { code: workflow.workflowCode, n: workflow.formCount })}
        </Typography.Text>
        <Typography.Paragraph
          type={workflow.description ? undefined : 'secondary'}
          style={{ marginBottom: 0 }}
          editable={canEdit ? { onChange: saveDescription, maxLength: DESCRIPTION_MAX, tooltip: t('editor.editDescription'), text: workflow.description ?? '', triggerType: ['icon', 'text'] } : false}
        >
          {workflow.description ?? t('editor.noDescription')}
        </Typography.Paragraph>
      </Flex>
    </SectionCard>
  );
}

/** Trang các bước của một quy trình đã có. */
function WorkflowEditor({ workflow }: { workflow: WorkflowDetail }) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('WORKFLOW_EDIT');
  const canPublish = usePermission('WORKFLOW_PUBLISH');
  const validation = useWorkflowValidation(workflow.id, canEdit || canPublish);
  const reorder = useReorderSteps();
  const deleteStep = useDeleteStep();
  const [pendingOrder, setPendingOrder] = useState<number[] | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);

  const steps = orderSteps(workflow.steps, pendingOrder);
  const isFull = steps.length >= MAX_STEPS;
  const flaggedStepIds = new Set(
    (validation.data?.checks ?? []).filter((check) => !check.passed && check.stepId !== undefined).map((check) => check.stepId ?? 0),
  );

  const handleReorder = (orderedStepIds: number[]) => {
    setPendingOrder(orderedStepIds);
    reorder.mutate({ workflowId: workflow.id, orderedStepIds }, { onSettled: () => setPendingOrder(null) });
  };

  const openStep = (step: WorkflowStep) => navigate(screenPath('SCR-47', { workflowId: workflow.id, stepId: step.id }));
  const openConditions = (step: WorkflowStep) => navigate(screenPath('SCR-48', { workflowId: workflow.id, stepId: step.id }));
  const addStep = () => navigate(screenPath('SCR-47', { workflowId: workflow.id, stepId: 'new' }));

  /** Xoá bị từ chối (bước luôn áp dụng cuối cùng) — hiện câu giải thích. */
  const showDeleteError = (error: unknown) => {
    if (!isAppError(error)) return;
    modal.error({
      title: t('editor.deleteStepBlocked'),
      content: <MessageText code={isMsgCode(error.code) ? error.code : 'MSG-91'} params={error.params} />,
      okText: t('common:action.understood'),
    });
  };

  const confirmDelete = (step: WorkflowStep) =>
    modal.confirm({
      title: t('editor.deleteStepTitle', { name: step.stepName }),
      content: (
        <Flex vertical>
          <span>{t('editor.deleteStepBody')}</span>
          {step.conditions.length > 0 ? <span>{t('editor.deleteStepWithConditions', { n: step.conditions.length })}</span> : null}
        </Flex>
      ),
      okText: t('common:action.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common:action.cancel'),
      onOk: () =>
        deleteStep
          .mutateAsync({ workflowId: workflow.id, stepId: step.id })
          .then(() => notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('editor.deletedStep', { name: step.stepName }) } }))
          .catch(showDeleteError),
    });

  // Đủ 7 bước thì nút bị khoá, rê chuột thấy câu giới hạn; người chỉ xem thì không có nút
  let addControl = null;
  if (canEdit) {
    const addButton = (
      <Button type="primary" disabled={isFull} onClick={addStep}>
        {t('editor.addStep')}
      </Button>
    );
    addControl = isFull ? <DisabledReason reason={<MessageText code="MSG-90" />}>{addButton}</DisabledReason> : addButton;
  }

  const headerActions = (
    <Space>
      {steps.length === 0 ? (
        <DisabledReason reason={t('list.diagramDisabled')}>
          <Button disabled>{t('editor.diagram')}</Button>
        </DisabledReason>
      ) : (
        <Button onClick={() => navigate(screenPath('SCR-49', { workflowId: workflow.id }))}>{t('editor.diagram')}</Button>
      )}
      {canPublish && workflow.status === 'DRAFT' ? (
        <Button type="primary" onClick={() => setPublishOpen(true)}>
          {t('editor.publish')}
        </Button>
      ) : null}
    </Space>
  );

  return (
    <Flex vertical gap={token.marginLG}>
      <WorkflowSummaryCard workflow={workflow} canEdit={canEdit} actions={headerActions} />
      {workflow.status === 'PUBLISHED' ? (
        <Alert
          type="info"
          showIcon
          message={<Trans t={t} i18nKey="editor.inUse" values={{ forms: workflow.formCount, tickets: workflow.runningTicketCount }} components={RICH} />}
        />
      ) : null}
      {workflow.status === 'ARCHIVED' ? <Alert type="warning" showIcon message={t('editor.archived')} /> : null}
      <ValidationBanner validation={validation.data} steps={workflow.steps} title={t('editor.missingTitle')} />

      <SectionCard
        title={t('editor.stepsTitle')}
        extra={
          <Space>
            <Typography.Text data-testid="step-counter" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {t('editor.stepCounter', { n: steps.length, max: MAX_STEPS })}
            </Typography.Text>
            {addControl}
          </Space>
        }
      >
        <Flex vertical gap={token.margin}>
          {steps.length === 0 ? (
            <EmptyState
              description={t('editor.emptySteps')}
              action={canEdit ? <Button onClick={addStep}>{t('editor.addStep')}</Button> : null}
            />
          ) : (
            <StepList
              steps={steps}
              canEdit={canEdit}
              saving={reorder.isPending}
              flaggedStepIds={flaggedStepIds}
              hasForms={workflow.formCount > 0}
              onReorder={handleReorder}
              onEdit={openStep}
              onConditions={openConditions}
              onDelete={confirmDelete}
            />
          )}
          <Alert type="info" showIcon message={t('editor.branchNote')} />
        </Flex>
      </SectionCard>

      <Flex justify="flex-end">
        <Button onClick={() => navigate(screenPath('SCR-45'))}>{t('editor.backToList')}</Button>
      </Flex>
      <PublishCheckModal workflowId={publishOpen ? workflow.id : null} workflowName={workflow.workflowName} onClose={() => setPublishOpen(false)} />
    </Flex>
  );
}

/** Trang cấu hình quy trình: tạo mới, nhân bản, hoặc các bước của quy trình đã có. */
export function WorkflowStepsPage() {
  const { t } = useTranslation('e_workflow');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const { workflowId } = useParams<{ workflowId: string }>();
  const [searchParams] = useSearchParams();
  const editingId = parseId(workflowId);
  const copyFromId = editingId === null ? parseId(searchParams.get('copyFrom')) : null;
  const workflowQuery = useWorkflow(editingId ?? copyFromId);
  const workflow = workflowQuery.data;
  const backToList = () => navigate(screenPath('SCR-45'));

  let title = t('editor.createTitle');
  if (copyFromId !== null) title = t('editor.cloneTitle');
  // Tên quy trình đã ở thẻ đầu trang (sửa được tại chỗ) — tiêu đề trang dùng tên màn để không lặp
  if (editingId !== null) title = t('screens.SCR-46');

  let content;
  if (workflowQuery.isLoading) {
    content = <Skeleton active paragraph={{ rows: 8 }} />;
  } else if (workflowQuery.error) {
    content = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else if (editingId !== null && workflow) {
    content = <WorkflowEditor workflow={workflow} />;
  } else {
    // Tạo xong thì thay địa chỉ sang quy trình mới, để nút Quay lại không mở lại biểu mẫu tạo
    const openCreated = (id: number) => navigate(screenPath('SCR-46', { workflowId: id }), { replace: true });
    content = <WorkflowCreateForm key={copyFromId ?? 'new'} source={workflow} onCreated={openCreated} onCancel={backToList} />;
  }

  const breadcrumb = [{ title: t('screens.SCR-45') }, { title: editingId !== null && workflow ? workflow.workflowName : title }];
  return (
    <PageContainer>
      <PageHeader title={title} description={editingId === null ? t('editor.createDescription') : undefined} breadcrumb={breadcrumb} />
      {content}
    </PageContainer>
  );
}
