/**
 * Popup Chạy lại khởi tạo bị lỗi.
 * Mở từ danh sách và chi tiết doanh nghiệp. Hiện lại sáu bước con với trạng thái lần chạy trước, đánh dấu bước lỗi và lý do.
 * Hai lựa chọn:
 * - *Chạy lại từ bước lỗi* — các bước đã xong không làm lại;
 * - *Xoá dấu vết và bắt đầu lại* — dọn tài nguyên dở dang rồi chạy từ đầu, phải gõ lại mã doanh nghiệp để xác nhận.
 * Sau khi bấm, tiến trình cập nhật ngay trong popup; thành công thì doanh nghiệp `ACTIVE` và thư báo khởi tạo hoàn tất được gửi tới quản trị doanh nghiệp.
 */
import { Alert, Button, Flex, Input, Modal, Result, Skeleton, theme } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { DrawnCheck, RESULT_ICON_SIZE } from '@/components/motion/DrawnCheck';

import { useProvisioning, useResetProvision, useRetryProvision } from '../api/platformQueries';

import { splitProvisionError } from './provisionError';
import { ProvisionSteps } from './ProvisionSteps';
import type { TenantStatusTarget } from './TenantStatusModal';

/** Bề rộng popup — đủ cho sáu bước kèm lý do lỗi. */
const MODAL_WIDTH = 560;

/** Props của `ProvisionRetryModal`. */
interface ProvisionRetryModalProps {
  /** Tenant khởi tạo lỗi; `null` = đóng popup. */
  tenant: TenantStatusTarget | null;
  /** Đóng popup. */
  onClose: () => void;
}

/** Popup xem bước lỗi và chạy lại khởi tạo. */
export function ProvisionRetryModal({ tenant, onClose }: ProvisionRetryModalProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const tenantId = tenant?.id;
  const progress = useProvisioning(tenantId);
  const retry = useRetryProvision(tenantId ?? 0);
  const reset = useResetProvision(tenantId ?? 0);
  const [showReset, setShowReset] = useState(false);
  const [typedCode, setTypedCode] = useState('');

  const status = progress.data?.status;
  const isFailed = status === 'PROVISION_FAILED';
  const isRunning = status === 'PROVISIONING' || status === 'PENDING';
  const isDone = status === 'ACTIVE';
  const failure = splitProvisionError(progress.data?.error ?? null);

  const close = () => {
    setShowReset(false);
    setTypedCode('');
    retry.reset();
    reset.reset();
    onClose();
  };

  const startRetry = () => {
    retry.mutate(undefined, { onSuccess: () => void progress.refetch() });
  };
  const startReset = () => {
    const onSuccess = () => {
      setShowReset(false);
      void progress.refetch();
    };
    reset.mutate(typedCode, { onSuccess });
  };
  const failedStepLabel = t(`provision.step.${failure.step}`, { defaultValue: failure.step });

  const footer = (
    <Flex justify="flex-end" gap={token.marginSM} wrap>
      <Button onClick={close}>{isDone ? t('common:action.close') : t('common:action.cancel')}</Button>
      {isFailed && !showReset ? (
        <>
          <Button danger onClick={() => setShowReset(true)}>
            {t('retryModal.resetStart')}
          </Button>
          <Button type="primary" loading={retry.isPending} onClick={startRetry}>
            {t('retryModal.retry')}
          </Button>
        </>
      ) : null}
      {isFailed && showReset ? (
        <Button type="primary" danger loading={reset.isPending} disabled={typedCode !== tenant?.tenantCode} onClick={startReset}>
          {t('retryModal.resetConfirm')}
        </Button>
      ) : null}
    </Flex>
  );

  return (
    <Modal open={tenant !== null} title={t('retryModal.title', { ten: tenant?.tenantName ?? '' })} onCancel={close} footer={footer} destroyOnHidden width={MODAL_WIDTH}>
      {progress.isLoading || !progress.data ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <Flex vertical gap={token.margin}>
          {isFailed ? (
            <Alert type="error" showIcon message={<MessageText code="MSG-64" params={{ tenBuoc: failedStepLabel, lyDoCuThe: failure.reason }} />} />
          ) : null}
          {isRunning ? <Alert type="info" showIcon message={t('retryModal.running')} /> : null}
          {isDone ? <Result status="success" icon={<DrawnCheck size={RESULT_ICON_SIZE} />} title={t('retryModal.done')} subTitle={t('retryModal.doneHint')} /> : null}
          <ProvisionSteps progress={progress.data} />
          {showReset ? (
            <Flex vertical gap={token.marginXS}>
              <Alert type="warning" showIcon message={t('retryModal.resetWarning')} />
              <label htmlFor="reset-confirm-code">{t('common:reasonModal.retypeCode', { code: tenant?.tenantCode ?? '' })}</label>
              <Input id="reset-confirm-code" value={typedCode} onChange={(event) => setTypedCode(event.target.value)} autoComplete="off" />
            </Flex>
          ) : null}
        </Flex>
      )}
    </Modal>
  );
}
