/**
 * Trang Cấu hình chi tiết bước: thêm bước mới (địa chỉ `steps/new`, bước nằm cuối danh sách) hoặc sửa một bước — tên, loại,
 * cách xác định nhóm người xử lý, luật chọn, dự phòng, thời hạn. Quy trình đã đủ 7 bước thì không thêm được. Biểu mẫu ở
 * StepForm.tsx; trang chỉ nạp quy trình và chọn chế độ. Dữ liệu lấy qua hook ở workflowQueries.ts.
 */
import { Alert, Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';

import { MessageText } from '@/components/feedback/MessageText';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import { useWorkflow } from '../api/workflowQueries';
import { StepForm } from '../components/StepForm';
import { MAX_STEPS } from '../types/workflow';

/** Đọc số nguyên dương từ chuỗi; `null` khi không có hoặc sai (ví dụ `new`). */
function parseId(value: string | undefined): number | null {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Trang cấu hình một bước của quy trình. */
export function StepDetailPage() {
  const { t } = useTranslation('e_workflow');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const params = useParams<{ workflowId: string; stepId: string }>();
  const workflowId = parseId(params.workflowId);
  const stepId = parseId(params.stepId);
  const canEditStep = usePermission('WORKFLOW_EDIT');
  const canEditRule = usePermission('ASSIGNMENT_RULE_EDIT');
  const workflowQuery = useWorkflow(workflowId);
  const workflow = workflowQuery.data;
  const step = workflow?.steps.find((candidate) => candidate.id === stepId);
  const isCreating = stepId === null;

  const backToSteps = () => navigate(screenPath('SCR-46', { workflowId: workflowId ?? 0 }));

  let title = isCreating ? t('step.createTitle') : t('screens.SCR-47');
  if (step) title = t('step.editTitle', { n: step.stepOrder, name: step.stepName });

  let content;
  if (workflowQuery.isLoading) {
    content = <Skeleton active paragraph={{ rows: 12 }} />;
  } else if (workflowQuery.error || !workflow || (!isCreating && !step)) {
    content = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else if (isCreating && workflow.steps.length >= MAX_STEPS) {
    content = <Alert type="warning" showIcon message={<MessageText code="MSG-90" />} />;
  } else {
    const openConditions = step ? () => navigate(screenPath('SCR-48', { workflowId: workflow.id, stepId: step.id })) : undefined;
    content = (
      <StepForm
        key={step?.id ?? 'new'}
        workflowId={workflow.id}
        step={step}
        nextOrder={workflow.steps.length + 1}
        canEditStep={canEditStep}
        canEditRule={canEditRule}
        onSaved={backToSteps}
        onLeave={backToSteps}
        onOpenConditions={openConditions}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={title}
        description={t('step.description')}
        breadcrumb={[{ title: t('screens.SCR-45') }, { title: workflow?.workflowName ?? '' }, { title }]}
      />
      {content}
    </PageContainer>
  );
}
