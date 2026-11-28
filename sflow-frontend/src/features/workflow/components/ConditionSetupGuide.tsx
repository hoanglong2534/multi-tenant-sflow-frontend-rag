/**
 * Hộp hướng dẫn thứ tự dựng một quy trình có điều kiện: điều kiện của bước lấy trường từ mẫu đơn, mà mẫu đơn chỉ gán được
 * quy trình đã xuất bản — nên phải đi đúng bốn bước. Hộp đánh dấu bước nào đã xong theo trạng thái quy trình và số mẫu đơn
 * đang gán, và cho lối đi thẳng tới bước kế.
 */
import { CheckCircleFilled } from '@ant-design/icons';
import { Alert, Flex, Steps, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';

import type { WorkflowDetail } from '../types/workflow';

/** Props của `ConditionSetupGuide`. */
interface ConditionSetupGuideProps {
  /** Quy trình đang cấu hình. */
  workflow: WorkflowDetail;
}

/** Chỉ số (đếm từ 0) của bước đang phải làm trong bốn bước. */
function currentStepOf(workflow: WorkflowDetail): number {
  if (workflow.status !== 'PUBLISHED') return 0;
  if (workflow.formCount === 0) return 1;
  return 2;
}

/** Hộp bốn bước dựng quy trình có điều kiện. */
export function ConditionSetupGuide({ workflow }: ConditionSetupGuideProps) {
  const { t } = useTranslation('e_workflow');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const canCreateForm = usePermission('FORM_CREATE');
  const canViewForms = usePermission('FORM_VIEW');
  const current = currentStepOf(workflow);
  const newFormPath = `${screenPath('SCR-41')}?workflowId=${workflow.id}`;

  // Lối đi cho từng bước — chỉ hiện ở bước đang phải làm, và chỉ khi người dùng có quyền làm bước đó
  const publishLink = <TransitionLink to={screenPath('SCR-46', { workflowId: workflow.id })}>{t('guide.openSteps')}</TransitionLink>;
  const formLinks = (
    <Flex gap={token.margin} wrap>
      {canCreateForm ? <TransitionLink to={newFormPath}>{t('guide.newForm')}</TransitionLink> : null}
      {canViewForms ? <TransitionLink to={screenPath('SCR-40')}>{t('guide.existingForm')}</TransitionLink> : null}
    </Flex>
  );

  const items = [
    { title: t('guide.step1'), description: current === 0 ? publishLink : null },
    { title: t('guide.step2'), description: current === 1 ? formLinks : null },
    { title: t('guide.step3') },
    { title: t('guide.step4') },
  ];

  return (
    <Alert
      type="info"
      showIcon
      data-testid="condition-setup-guide"
      message={t('guide.title')}
      description={
        <Flex vertical gap={token.marginSM}>
          <Steps
            direction="vertical"
            size="small"
            current={current}
            items={items.map((item, index) => ({ ...item, icon: index < current ? <CheckCircleFilled style={{ color: token.colorSuccess }} /> : undefined }))}
          />
          <Typography.Text type="secondary">{t('guide.safeNote')}</Typography.Text>
        </Flex>
      }
    />
  );
}
