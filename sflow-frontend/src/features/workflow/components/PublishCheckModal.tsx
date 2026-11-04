/**
 * Hộp "Kiểm tra trước khi xuất bản" của quy trình: chạy bảy mục kiểm ở máy chủ rồi hiện kết quả. Đạt hết thì hiện tóm tắt số
 * bước một đơn sẽ sinh và nút Xuất bản; có mục chưa đạt thì liệt kê từng mục kèm liên kết tới đúng bước cần sửa, không có nút
 * Xuất bản. Máy chủ vẫn kiểm lại khi xuất bản — quy trình bị sửa sau lần kiểm thì hộp quay về danh sách mục chưa đạt.
 * Quy trình chưa có bước nào thì không liệt kê các mục "đã đạt" (đạt chỉ vì chưa có gì để sai) mà gợi ý thêm bước.
 */
import { CheckCircleFilled, CloseCircleFilled, DownOutlined, UpOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, List, Modal, Spin, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { isMsgCode } from '@/config/messages';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';

import { usePublishWorkflow, useWorkflow, useWorkflowValidation } from '../api/workflowQueries';
import type { ValidationCheck, WorkflowStep } from '../types/workflow';
import { failedChecks, failText, passText } from '../utils/checkMessages';

/** Props của `PublishCheckModal`. */
interface PublishCheckModalProps {
  /** Quy trình cần kiểm; `null` = hộp đóng. */
  workflowId: number | null;
  /** Tên quy trình hiện ở tiêu đề hộp. */
  workflowName: string;
  /** Đóng hộp. */
  onClose: () => void;
}

/** Một dòng mục chưa đạt, kèm liên kết sửa khi mục gắn với một bước. */
function FailedCheckItem({ check, steps, workflowId }: { check: ValidationCheck; steps: WorkflowStep[]; workflowId: number }) {
  const { t } = useTranslation('e_workflow');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  return (
    <List.Item data-testid="publish-check-failed">
      <Flex gap={token.marginXS} align="flex-start" style={{ width: '100%' }}>
        <CloseCircleFilled style={{ color: token.colorError, marginTop: 4 }} aria-hidden />
        <Flex vertical gap={token.marginXXS}>
          <Typography.Text>{failText(check, steps, t)}</Typography.Text>
          {check.stepId !== undefined ? (
            <TransitionLink to={screenPath('SCR-47', { workflowId, stepId: check.stepId })}>
              {t('publish.fixStep', { n: check.stepOrder })}
            </TransitionLink>
          ) : null}
        </Flex>
      </Flex>
    </List.Item>
  );
}

/** Số của mục kiểm "quy trình có ít nhất một bước". */
const HAS_STEPS_CHECK_NO = 1;

/** Hộp kiểm hợp lệ và xuất bản một quy trình. */
export function PublishCheckModal({ workflowId, workflowName, onClose }: PublishCheckModalProps) {
  const { t } = useTranslation(['e_workflow', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const canEdit = usePermission('WORKFLOW_EDIT');
  const open = workflowId !== null;
  const validation = useWorkflowValidation(workflowId, open);
  const workflow = useWorkflow(workflowId);
  const publish = usePublishWorkflow();
  // Lỗi máy chủ trả khi bấm Xuất bản (quy trình bị sửa sau lần kiểm, hoặc không còn ở trạng thái nháp)
  const [rejection, setRejection] = useState<unknown>(null);
  // Mục đã đạt thu gọn mặc định — người dùng cần chú ý mục chưa đạt
  const [showPassed, setShowPassed] = useState(false);

  const steps = workflow.data?.steps ?? [];
  const result = validation.data;
  const failed = result ? failedChecks(result.checks) : [];
  const passed = result ? result.checks.filter((check) => check.passed) : [];
  // Chưa có bước nào: các mục khác "đạt" chỉ vì chưa có gì để kiểm — không liệt kê để người đọc khỏi hiểu nhầm
  const hasNoSteps = failed.some((check) => check.no === HAS_STEPS_CHECK_NO);
  const isValid = result?.valid === true && rejection === null;

  const close = () => {
    setRejection(null);
    onClose();
  };

  const addFirstStep = () => {
    if (workflowId === null) return;
    close();
    navigate(screenPath('SCR-47', { workflowId, stepId: 'new' }));
  };

  const submit = async () => {
    if (workflowId === null) return;
    try {
      await publish.mutateAsync(workflowId);
      close();
    } catch (error) {
      setRejection(error);
      void validation.refetch();
    }
  };

  let body;
  if (validation.isLoading || workflow.isLoading) {
    body = (
      <Flex justify="center" align="center" gap={token.marginSM} style={{ padding: token.paddingLG }}>
        <Spin size="small" />
        <Typography.Text type="secondary">{t('publish.checking')}</Typography.Text>
      </Flex>
    );
  } else if (validation.error || workflow.error || !result) {
    body = <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />;
  } else {
    const rejectionCode = isAppError(rejection) && isMsgCode(rejection.code) ? rejection.code : null;
    body = (
      <Flex vertical gap={token.margin}>
        {rejectionCode ? <Alert type="error" showIcon message={<MessageText code={rejectionCode} params={isAppError(rejection) ? rejection.params : undefined} />} /> : null}
        {isValid ? (
          <Alert
            type="success"
            showIcon
            data-testid="publish-check-valid"
            message={t('publish.valid')}
            description={t('publish.summary', {
              steps: result.summary.steps,
              conditional: result.summary.conditionalSteps,
              min: result.summary.minStepsPerTicket,
              max: result.summary.maxStepsPerTicket,
            })}
          />
        ) : null}
        {/* Chưa mẫu đơn nào dùng: nhắc việc kế tiếp, vì điều kiện của bước chỉ thêm được sau khi có mẫu đơn gán quy trình */}
        {isValid && workflow.data?.formCount === 0 ? (
          <Typography.Text type="secondary" data-testid="publish-next-hint">
            {t('publish.nextHint')}
          </Typography.Text>
        ) : null}
        {failed.length > 0 ? (
          <>
            <Alert type="error" showIcon message={t('publish.invalid', { n: failed.length })} />
            <List
              size="small"
              bordered
              dataSource={failed}
              renderItem={(check) => <FailedCheckItem check={check} steps={steps} workflowId={workflowId ?? 0} />}
            />
          </>
        ) : null}
        {hasNoSteps ? (
          <Flex vertical gap={token.marginXS} align="flex-start" data-testid="publish-check-no-steps">
            <Typography.Text type="secondary">{t('publish.otherChecksLater')}</Typography.Text>
            {canEdit ? (
              <Button type="link" style={{ padding: 0 }} onClick={addFirstStep}>
                {t('publish.addFirstStep')}
              </Button>
            ) : null}
          </Flex>
        ) : null}
        {passed.length > 0 && !hasNoSteps ? (
          <Flex vertical gap={token.marginXXS} align="flex-start">
            <Button type="link" size="small" style={{ padding: 0 }} aria-expanded={showPassed} onClick={() => setShowPassed((shown) => !shown)}>
              {showPassed ? <UpOutlined /> : <DownOutlined />} {t('publish.passedGroup', { n: passed.length })}
            </Button>
            {showPassed
              ? passed.map((check) => (
                  <Typography.Text key={check.no}>
                    <CheckCircleFilled style={{ color: token.colorSuccess, marginInlineEnd: token.marginXS }} aria-hidden />
                    {passText(check, t)}
                  </Typography.Text>
                ))
              : null}
          </Flex>
        ) : null}
      </Flex>
    );
  }

  const footer = isValid
    ? [
        <Button key="cancel" onClick={close}>
          {t('common:action.cancel')}
        </Button>,
        <Button key="publish" type="primary" loading={publish.isPending} onClick={() => void submit()}>
          {t('publish.publish')}
        </Button>,
      ]
    : [
        <Button key="ok" type="primary" onClick={close}>
          {t('common:action.understood')}
        </Button>,
      ];

  return (
    <Modal open={open} title={t('publish.title', { name: workflowName })} onCancel={close} footer={footer} width={640} destroyOnHidden>
      {body}
    </Modal>
  );
}
