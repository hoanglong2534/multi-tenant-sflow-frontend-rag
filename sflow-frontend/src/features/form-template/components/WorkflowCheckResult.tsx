/**
 * Kết quả kiểm quy trình gán cho mẫu đơn ở trang thông tin chung: quy trình dùng được hay thiếu trường mà điều kiện
 * của bước cần.
 */
import { Alert, Flex, List, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';

import { useWorkflowCheck } from '../api/formQueries';
import type { MissingCondition } from '../types/form';
import { conditionText } from '../utils/conditionText';

/** Danh sách điều kiện của quy trình không giải được với mẫu đơn này. */
function MissingConditionList({ items }: { items: MissingCondition[] }) {
  const { t } = useTranslation('d_form');
  return (
    <List
      size="small"
      dataSource={items}
      renderItem={(item) => (
        <List.Item data-testid="missing-condition">
          {t('general.missingCondition', {
            step: item.stepOrder,
            stepName: item.stepName,
            condition: conditionText(item.condition, t),
            field: item.fieldKey,
          })}
        </List.Item>
      )}
    />
  );
}

/** Khối kết quả đối chiếu quy trình đang chọn với trường của mẫu đơn. */
export function WorkflowCheckResult({
  formId,
  workflowId,
  workflowName,
}: {
  formId: number | null;
  workflowId: number | null;
  workflowName: string;
}) {
  const { t } = useTranslation('d_form');
  const check = useWorkflowCheck(formId, workflowId);
  if (workflowId === null) return null;
  if (formId === null) return <Alert type="info" showIcon message={t('general.checkAfterBuild')} />;
  if (check.isLoading || !check.data) return null;
  if (check.data.resolvable)
    return <Alert type="success" showIcon data-testid="workflow-check-ok" message={t('general.checkOk')} />;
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
