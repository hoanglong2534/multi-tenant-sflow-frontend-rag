/**
 * Trang Sơ đồ quy trình: sơ đồ TỰ SINH từ danh sách bước và điều kiện, chỉ xem — kéo chỉ di chuyển khung nhìn, không sửa
 * được gì trên sơ đồ. Hình thoi là điều kiện bỏ qua bước: nhánh "không thoả" vòng qua bước rồi nhập lại ngay sau, không phải
 * nhánh song song. Bước luôn áp dụng có dấu ★. Bấm một bước để xem đủ cấu hình; xuất sơ đồ ra PNG hoặc PDF.
 */
import { Alert, Button, Descriptions, Drawer, Flex, Skeleton, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { DiagramExportButton } from '@/components/diagram/DiagramExportButton';
import { FlowDiagram, type FlowDiagramStep } from '@/components/diagram/FlowDiagram';
import { layoutFlow } from '@/components/diagram/layoutFlow';
import { ZoomPanViewport } from '@/components/diagram/ZoomPanViewport';
import { EmptyState } from '@/components/feedback/EmptyState';
import { QueryErrorView } from '@/components/feedback/QueryStateView';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import { useWorkflow, useWorkflowValidation } from '../api/workflowQueries';
import { ValidationBanner } from '../components/ValidationBanner';
import type { WorkflowDetail, WorkflowStep } from '../types/workflow';
import { approverText, conditionSummary, mayResolveMany, slaSummary } from '../utils/stepSummary';

/** Bề cao khung xem sơ đồ, điểm ảnh — vừa màn 1280 × 800 mà không phải cuộn trang. */
const VIEWPORT_HEIGHT = 560;

/** Bảng thông tin bên phải: đủ cấu hình của bước được bấm trên sơ đồ. */
function StepDetailDrawer({ workflowId, step, onClose }: { workflowId: number; step: WorkflowStep | null; onClose: () => void }) {
  const { t } = useTranslation('e_workflow');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('WORKFLOW_EDIT');
  if (!step) return null;
  const ruleText = step.assignmentRuleType ? t(`rule.${step.assignmentRuleType}`) : t('diagram.noRule');
  return (
    <Drawer
      open
      width={420}
      title={t('diagram.panelTitle', { n: step.stepOrder, name: step.stepName })}
      onClose={onClose}
      extra={
        canEdit ? (
          <Button type="primary" onClick={() => navigate(screenPath('SCR-47', { workflowId, stepId: step.id }))}>
            {t('diagram.editStep')}
          </Button>
        ) : null
      }
    >
      <Descriptions column={1} size="small" bordered>
        <Descriptions.Item label={t('step.code')}>{step.stepCode}</Descriptions.Item>
        <Descriptions.Item label={t('step.type')}>{t(`stepType.${step.stepType}`)}</Descriptions.Item>
        <Descriptions.Item label={t('diagram.approver')}>{approverText(step, t)}</Descriptions.Item>
        <Descriptions.Item label={t('diagram.rule')}>{mayResolveMany(step.approverType) ? ruleText : t('diagram.ruleNotNeeded')}</Descriptions.Item>
        <Descriptions.Item label={t('step.fallback')}>{step.fallbackUser?.name ?? t('diagram.noFallback')}</Descriptions.Item>
        <Descriptions.Item label={t('step.sla')}>{slaSummary(step.slaHours, t)}</Descriptions.Item>
        <Descriptions.Item label={t('diagram.conditions')}>{conditionSummary(step.conditions, t)}</Descriptions.Item>
      </Descriptions>
    </Drawer>
  );
}

/** Đổi các bước thành dữ liệu vẽ sơ đồ; bước thiếu luật chọn có viền cảnh báo. */
function useDiagramSteps(steps: WorkflowStep[]): FlowDiagramStep[] {
  const { t } = useTranslation('e_workflow');
  return steps.map((step) => {
    const isAlways = step.conditions.length === 0;
    const ruleLine = mayResolveMany(step.approverType) && step.assignmentRuleType ? ` · ${t(`rule.${step.assignmentRuleType}`)}` : '';
    return {
      id: String(step.id),
      ariaLabel: t('diagram.stepAria', { n: step.stepOrder, name: step.stepName }),
      warning: mayResolveMany(step.approverType) && step.assignmentRuleType === null,
      skipLabel: t('diagram.skip', { n: step.stepOrder }),
      condition: isAlways ? null : conditionSummary(step.conditions, t),
      content: (
        <>
          <div style={{ fontWeight: 600 }}>
            {step.stepOrder}. {step.stepName}
            {isAlways ? <span title={t('diagram.always')}> ★</span> : null}
          </div>
          <div>
            {t(`stepType.${step.stepType}`)} · {slaSummary(step.slaHours, t)}
          </div>
          <div style={{ opacity: 0.75 }}>
            {approverText(step, t)}
            {ruleLine}
          </div>
        </>
      ),
    };
  });
}

/** Phần sơ đồ của một quy trình đã nạp. */
function DiagramView({ workflow }: { workflow: WorkflowDetail }) {
  const { t } = useTranslation('e_workflow');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('WORKFLOW_EDIT');
  const canPublish = usePermission('WORKFLOW_PUBLISH');
  const validation = useWorkflowValidation(workflow.id, canEdit || canPublish);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const diagramSteps = useDiagramSteps(workflow.steps);
  const layout = layoutFlow(diagramSteps.map((step) => ({ id: step.id, hasCondition: step.condition !== null })));
  const selectedStep = workflow.steps.find((step) => String(step.id) === selectedId) ?? null;
  const labels = { startLabel: t('diagram.start'), endLabel: t('diagram.end'), passLabel: t('diagram.pass') };

  if (workflow.steps.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          description={t('diagram.empty')}
          action={
            canEdit ? (
              <Button type="primary" onClick={() => navigate(screenPath('SCR-46', { workflowId: workflow.id }))}>
                {t('diagram.addStep')}
              </Button>
            ) : null
          }
        />
      </SectionCard>
    );
  }

  return (
    <Flex vertical gap={token.margin}>
      <Alert type="info" showIcon message={t('diagram.readOnly')} />
      <ValidationBanner validation={validation.data} steps={workflow.steps} title={t('diagram.invalidTitle')} />
      <SectionCard
        title={t('diagram.canvasTitle', { n: workflow.steps.length })}
        extra={
          <DiagramExportButton
            fileBaseName={`so-do-quy-trinh-${workflow.workflowCode.toLowerCase()}`}
            renderDiagram={(ref) => <FlowDiagram ref={ref} steps={diagramSteps} {...labels} title={workflow.workflowName} />}
          />
        }
      >
        <ZoomPanViewport
          contentWidth={layout.width}
          contentHeight={layout.height}
          height={VIEWPORT_HEIGHT}
          labels={{
            viewport: t('diagram.viewport'),
            zoomIn: t('diagram.zoomIn'),
            zoomOut: t('diagram.zoomOut'),
            zoom: t('diagram.zoom'),
            fit: t('diagram.fit'),
          }}
        >
          <FlowDiagram steps={diagramSteps} {...labels} selectedId={selectedId} onStepClick={setSelectedId} drawEdges />
        </ZoomPanViewport>
        <Typography.Paragraph type="secondary" style={{ marginTop: token.marginSM, marginBottom: 0 }}>
          {t('diagram.legend')}
        </Typography.Paragraph>
      </SectionCard>
      <StepDetailDrawer workflowId={workflow.id} step={selectedStep} onClose={() => setSelectedId(null)} />
    </Flex>
  );
}

/** Trang sơ đồ tự sinh của một quy trình. */
export function WorkflowDiagramPage() {
  const { t } = useTranslation('e_workflow');
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('WORKFLOW_EDIT');
  const { workflowId } = useParams<{ workflowId: string }>();
  const id = Number.parseInt(workflowId ?? '', 10);
  const workflowQuery = useWorkflow(Number.isInteger(id) && id > 0 ? id : null);
  const workflow = workflowQuery.data;
  const title = workflow ? t('diagram.title', { name: workflow.workflowName }) : t('common:screens.SCR-49');

  let content;
  if (workflowQuery.isLoading) {
    content = <Skeleton active paragraph={{ rows: 10 }} />;
  } else if (workflowQuery.error || !workflow) {
    content = <QueryErrorView error={workflowQuery.error} onRetry={() => void workflowQuery.refetch()} />;
  } else {
    content = <DiagramView workflow={workflow} />;
  }

  return (
    <PageContainer>
      <PageHeader
        title={title}
        breadcrumb={[{ title: t('common:screens.SCR-45') }, { title: workflow?.workflowName ?? '' }, { title: t('common:screens.SCR-49') }]}
        extra={
          canEdit && workflow ? (
            <Button onClick={() => navigate(screenPath('SCR-46', { workflowId: workflow.id }))}>{t('diagram.edit')}</Button>
          ) : null
        }
      />
      {content}
    </PageContainer>
  );
}
