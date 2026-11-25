/**
 * Khối tiến độ ở bước Khởi tạo của trang Khởi tạo doanh nghiệp. Khi đang chạy: vòng xoay quanh chữ thương hiệu, câu mời chờ,
 * thanh "Tiến độ khởi tạo" theo phần trăm, tên bước đang chạy và một câu tục ngữ đổi dần. Xong hoặc lỗi thì chỉ còn thanh
 * phần trăm kèm dòng trạng thái — câu báo xong, báo lỗi và nút chạy lại do trang hiện. Phần trăm tính ở provisionPercent.ts.
 */
import { Flex, Progress, theme, Typography, type ProgressProps } from 'antd';
import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';

import type { ProvisionProgress, ProvisionStepName } from '../types/tenant';

import { activeStepOf, provisionPercent } from './provisionPercent';

/** Bề rộng tối đa của khối, px — giữ thanh tiến độ và câu chữ gọn ở giữa thẻ trên màn rộng. */
const PANEL_MAX_WIDTH = 640;
/** Đường kính vòng xoay, px. */
const RING_SIZE = 140;
/** Độ dày nét vòng xoay, px. */
const RING_THICKNESS = 6;
/** Độ cao thanh tiến độ, px. */
const BAR_HEIGHT = 12;
/** Bề dày vạch màu chủ đạo bên trái khung câu tục ngữ, px. */
const QUOTE_BORDER_WIDTH = 3;
/** Chu kỳ cập nhật thời gian chờ của bước đang chạy, mili giây — để thanh nhích dần giữa hai lần hỏi máy chủ. */
const ELAPSED_TICK_MS = 500;
/** Mỗi câu tục ngữ hiện trong 8 giây rồi đổi câu khác. */
const QUOTE_ROTATE_MS = 8_000;
/** Khoá các câu tục ngữ ở tệp dịch (`provision.quotes.<khoá>`), theo thứ tự hiện. */
const QUOTE_KEYS = ['practice', 'persistence', 'teamwork', 'patience', 'learning', 'together'] as const;

/** Props của `ProvisionProgressPanel`. */
interface ProvisionProgressPanelProps {
  /** Tiến trình khởi tạo; `undefined` khi máy chủ chưa trả lần đầu. */
  progress: ProvisionProgress | undefined;
  /** Tên doanh nghiệp đang khởi tạo, hiện trong câu mời chờ. */
  tenantName: string;
}

/** Mốc bắt đầu của bước đang chạy (đo ở giao diện) và thời điểm vừa đo. */
interface StepClock {
  /** Bước đang được đo; `null` khi chưa đo bước nào. */
  step: ProvisionStepName | null;
  /** Lúc giao diện thấy bước bắt đầu chạy, mili giây. */
  startedAt: number;
  /** Lần đo gần nhất, mili giây. */
  now: number;
}

/**
 * Thời gian bước đang chạy đã chạy, mili giây — đo từ lúc giao diện thấy bước đó bắt đầu, vì máy chủ không trả mốc bắt đầu.
 * Tự cập nhật mỗi nửa giây khi còn bước chạy; không có bước nào chạy thì trả 0.
 */
function useRunningStepElapsed(runningStep: ProvisionStepName | null): number {
  const [clock, setClock] = useState<StepClock>({ step: null, startedAt: 0, now: 0 });

  useEffect(() => {
    if (runningStep === null) {
      return;
    }
    const startedAt = Date.now();
    setClock({ step: runningStep, startedAt, now: startedAt });
    const timer = window.setInterval(() => {
      setClock((previous) => ({ ...previous, now: Date.now() }));
    }, ELAPSED_TICK_MS);
    return () => window.clearInterval(timer);
  }, [runningStep]);

  // Lần vẽ ngay sau khi đổi bước: đồng hồ còn của bước trước — coi như bước mới vừa bắt đầu, để thanh không vọt lên rồi tụt lại
  const isMeasuringThisStep = runningStep !== null && clock.step === runningStep;
  return isMeasuringThisStep ? clock.now - clock.startedAt : 0;
}

/** Vòng xoay chờ: vòng nền màu nhạt, một cung màu chủ đạo quay quanh chữ thương hiệu (giảm chuyển động: cung đứng yên). */
function WaitingRing() {
  const { token } = theme.useToken();
  const circle: CSSProperties = {
    position: 'absolute',
    inset: 0,
    borderRadius: '50%',
    border: `${RING_THICKNESS}px solid ${token.colorPrimaryBg}`,
  };
  const arc: CSSProperties = { ...circle, borderColor: 'transparent', borderTopColor: token.colorPrimary };
  return (
    <Flex aria-hidden align="center" justify="center" style={{ position: 'relative', width: RING_SIZE, height: RING_SIZE }}>
      <span style={circle} />
      <span className="sflow-provision-arc" style={arc} />
      <BrandMark size="md" />
    </Flex>
  );
}

/** Câu tục ngữ đổi sau mỗi 8 giây — mỗi lần đổi, câu mới hiện dần (giảm chuyển động: đổi tức thì). */
function WaitingQuote() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const [quoteIndex, setQuoteIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setQuoteIndex((index) => (index + 1) % QUOTE_KEYS.length);
    }, QUOTE_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, []);

  const quoteKey = QUOTE_KEYS[quoteIndex];
  return (
    <figure
      style={{
        width: '100%',
        margin: 0,
        padding: `${token.paddingSM}px ${token.padding}px`,
        background: token.colorFillQuaternary,
        borderInlineStart: `${QUOTE_BORDER_WIDTH}px solid ${token.colorPrimary}`,
        borderRadius: token.borderRadius,
      }}
    >
      {/* Đổi `key` để khối được dựng lại và chạy lại hiệu ứng hiện dần ở mỗi câu mới */}
      <Flex key={quoteKey} vertical gap={token.marginXXS} className="sflow-quote-swap">
        <blockquote style={{ margin: 0 }}>
          <Typography.Text italic>{t(`provision.quotes.${quoteKey}.text`)}</Typography.Text>
        </blockquote>
        <figcaption>
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            — {t(`provision.quotes.${quoteKey}.source`)}
          </Typography.Text>
        </figcaption>
      </Flex>
    </figure>
  );
}

/**
 * Dòng trạng thái dưới thanh tiến độ: đang chờ bắt đầu · bước đang chạy · bước bị dừng · đã xong cả sáu bước. Máy chủ thật
 * chuyển doanh nghiệp sang hoạt động khi bước cuối còn đang gửi thư — lúc đó vẫn ghi bước cuối đang chạy.
 */
function statusLine(progress: ProvisionProgress | undefined, t: (key: string, options?: Record<string, unknown>) => string): string {
  if (!progress) {
    return t('provision.starting');
  }
  const total = progress.steps.length;
  const activeStep = activeStepOf(progress);
  if (!activeStep) {
    const allDone = total > 0 && progress.steps.every((step) => step.state === 'DONE');
    return allDone ? t('provision.allStepsDone', { total }) : t('provision.queued');
  }
  const stepText = { no: activeStep.no, total, name: t(`provision.step.${activeStep.name}`) };
  return activeStep.state === 'FAILED' ? t('provision.stoppedAtStep', stepText) : t('provision.currentStep', stepText);
}

/** Trạng thái của thanh antd theo trạng thái doanh nghiệp: xong tô xanh, lỗi tô đỏ kèm dấu, còn lại tô màu chủ đạo. */
function barStatus(progress: ProvisionProgress | undefined): ProgressProps['status'] {
  if (progress?.status === 'ACTIVE') {
    return 'success';
  }
  if (progress?.status === 'PROVISION_FAILED') {
    return 'exception';
  }
  return 'normal';
}

/** Khối tiến độ khởi tạo doanh nghiệp: vòng chờ, phần trăm, bước đang chạy và câu tục ngữ khi đang chạy. */
export function ProvisionProgressPanel({ progress, tenantName }: ProvisionProgressPanelProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const runningStep = progress?.steps.find((step) => step.state === 'RUNNING')?.name ?? null;
  const elapsedMs = useRunningStepElapsed(runningStep);
  const percent = provisionPercent(progress, elapsedMs);
  const status = barStatus(progress);
  const isWaiting = status === 'normal';
  const email = progress?.status === 'ACTIVE' ? progress.credentialEmail : undefined;
  // Đang chạy thì thanh tô chuyển từ màu chủ đạo nhạt sang đậm; xong, lỗi thì để antd tô màu theo trạng thái
  const waitingBarColor = { from: token.colorPrimaryBorderHover, to: token.colorPrimary };
  let percentColor = token.colorPrimary;
  if (status === 'success') {
    percentColor = token.colorSuccess;
  }
  if (status === 'exception') {
    percentColor = token.colorError;
  }

  return (
    <Flex vertical align="center" gap={token.marginLG} style={{ width: '100%', maxWidth: PANEL_MAX_WIDTH, marginInline: 'auto' }}>
      {isWaiting ? (
        <Flex vertical align="center" gap={token.marginSM}>
          <WaitingRing />
          <Typography.Title level={4} style={{ margin: 0, textAlign: 'center' }}>
            {t('provision.waitTitle')}
          </Typography.Title>
          <Typography.Text type="secondary" style={{ textAlign: 'center' }}>
            {t('provision.waitHint', { ten: tenantName })}
          </Typography.Text>
        </Flex>
      ) : null}

      <Flex vertical gap={token.marginXS} style={{ width: '100%' }}>
        <Flex justify="space-between" align="baseline" gap={token.marginSM}>
          <Typography.Text strong>{t('provision.progressLabel')}</Typography.Text>
          <Typography.Text strong style={{ color: percentColor }} data-testid="provision-percent">
            {percent}%
          </Typography.Text>
        </Flex>
        <Progress
          percent={percent}
          status={status}
          showInfo={false}
          size={['100%', BAR_HEIGHT]}
          strokeColor={isWaiting ? waitingBarColor : undefined}
          aria-label={t('provision.progressLabel')}
          style={{ margin: 0 }}
        />
        <Typography.Text type="secondary" role="status" style={{ fontSize: token.fontSizeSM }}>
          {statusLine(progress, t)}
        </Typography.Text>
        {email ? (
          <Typography.Text type={email.status === 'FAILED' ? 'danger' : 'secondary'} style={{ fontSize: token.fontSizeSM }}>
            {t(`provision.email.${email.status}`, { attempts: email.attempts ?? 0 })}
          </Typography.Text>
        ) : null}
      </Flex>

      {isWaiting ? <WaitingQuote /> : null}
    </Flex>
  );
}
