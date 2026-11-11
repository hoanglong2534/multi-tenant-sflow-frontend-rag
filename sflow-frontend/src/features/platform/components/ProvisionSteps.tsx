/**
 * Danh sách sáu bước con của lần khởi tạo doanh nghiệp (trang khởi tạo, popup chạy lại): mỗi bước một ký hiệu — đã xong
 * kèm thời gian · đang chạy · chưa tới · lỗi. Không chỉ hiện một vòng xoay chung. Bước lỗi hiện kèm lý do.
 */
import { CheckCircleFilled, CloseCircleFilled, LoadingOutlined, MinusCircleOutlined } from '@ant-design/icons';
import { Flex, theme, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { VisuallyHidden } from '@/components/a11y/VisuallyHidden';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatNumber } from '@/utils/format/number';

import type { ProvisionProgress, ProvisionStep } from '../types/tenant';

const MS_PER_SECOND = 1000;

/** Props của `ProvisionSteps`. */
interface ProvisionStepsProps {
  /** Tiến trình khởi tạo. */
  progress: ProvisionProgress;
}

/** Ký hiệu của một bước theo trạng thái. */
function StepIcon({ state }: { state: ProvisionStep['state'] }) {
  const { token } = theme.useToken();
  const icons: Record<ProvisionStep['state'], ReactNode> = {
    DONE: <CheckCircleFilled style={{ color: token.colorSuccess }} />,
    RUNNING: <LoadingOutlined style={{ color: token.colorPrimary }} />,
    FAILED: <CloseCircleFilled style={{ color: token.colorError }} />,
    PENDING: <MinusCircleOutlined style={{ color: token.colorTextQuaternary }} />,
  };
  return <span aria-hidden>{icons[state]}</span>;
}

/** Danh sách sáu bước khởi tạo kèm trạng thái và thời gian. */
export function ProvisionSteps({ progress }: ProvisionStepsProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const language = currentLanguage();
  return (
    <Flex vertical gap={token.marginSM} role="list" aria-label={t('provision.stepsLabel')}>
      {progress.steps.map((step) => {
        const seconds = step.durationMs === null ? null : formatNumber(step.durationMs / MS_PER_SECOND, language, 1);
        return (
          <Flex key={step.name} role="listitem" data-state={step.state} align="flex-start" gap={token.marginSM}>
            <StepIcon state={step.state} />
            <Flex vertical style={{ flex: 1 }}>
              <Typography.Text strong={step.state === 'RUNNING'} type={step.state === 'PENDING' ? 'secondary' : undefined}>
                {step.no}. {t(`provision.step.${step.name}`)}
                <VisuallyHidden> — {t(`provision.state.${step.state}`)}</VisuallyHidden>
              </Typography.Text>
              {seconds !== null && step.state === 'DONE' ? (
                <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                  {t('provision.seconds', { n: seconds })}
                </Typography.Text>
              ) : null}
              {step.state === 'FAILED' && progress.error ? (
                <Typography.Text type="danger" style={{ fontSize: token.fontSizeSM }}>
                  {progress.error}
                </Typography.Text>
              ) : null}
              {step.name === 'ACTIVATE' && progress.credentialEmail ? (
                <Typography.Text
                  type={progress.credentialEmail.status === 'FAILED' ? 'danger' : 'secondary'}
                  style={{ fontSize: token.fontSizeSM }}
                >
                  {t(`provision.email.${progress.credentialEmail.status}`, {
                    attempts: progress.credentialEmail.attempts ?? 0,
                  })}
                  {progress.credentialEmail.status === 'FAILED' && progress.credentialEmail.lastError
                    ? ` — ${progress.credentialEmail.lastError}`
                    : null}
                </Typography.Text>
              ) : null}
            </Flex>
          </Flex>
        );
      })}
    </Flex>
  );
}
