/**
 * Trang Mức dùng trợ lý và hạn mức tri thức: trong một tháng doanh nghiệp đã dùng bao nhiêu so với gói — lượt hỏi, số đoạn
 * tri thức, số tài liệu theo trạng thái, dung lượng tài liệu — kèm số token (chỉ để theo dõi, không chặn) và biểu đồ lượt
 * hỏi theo ngày. Chỉ số từ 90 % viền vàng và có dải cảnh báo; hết lượt hỏi thì viền đỏ.
 */
import { Alert, Col, Flex, Row, Select, Skeleton, theme, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DailyBarChart, type DailyBarPoint } from '@/components/chart/DailyBarChart';
import { EmptyState } from '@/components/feedback/EmptyState';
import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { CountUp } from '@/components/motion/CountUp';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { UsageBar, USAGE_WARNING_PERCENT } from '@/components/status/UsageBar';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { currentLanguage } from '@/lib/i18n/i18n';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDate, formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';
import { usagePercent } from '@/utils/format/quota';

import { useAiUsage } from '../api/knowledgeQueries';
import { UsageWarningBanners } from '../components/KnowledgeBits';
import type { AiUsage } from '../types/aiConfig';
import { usageWarnings } from '../utils/usageWarnings';

const FULL_PERCENT = 100;
const MONTH_SELECT_WIDTH = 140;

/** Mức nhấn của một ô số liệu: thường · sắp chạm (viền vàng) · đã hết (viền đỏ). */
type MetricLevel = 'normal' | 'warning' | 'error';

/** Mức nhấn theo phần trăm đã dùng. */
function levelOf(percent: number | null): MetricLevel {
  if (percent === null) return 'normal';
  if (percent >= FULL_PERCENT) return 'error';
  return percent >= USAGE_WARNING_PERCENT ? 'warning' : 'normal';
}

/** Props của `MetricCard`. */
interface MetricCardProps {
  /** Tiêu đề ô. */
  title: string;
  /** Mức nhấn. */
  level?: MetricLevel;
  /** Đích khi nhấp ô; bỏ trống thì ô chỉ để xem. */
  to?: string;
  /** Nội dung ô. */
  children: ReactNode;
  /** Khoá kiểm thử. */
  testId: string;
}

/**
 * Một ô số liệu có viền theo mức nhấn; có đích thì cả ô là liên kết và nhấc lên khi rê chuột.
 * Viền, nền đặt trên phần tử ngoài cùng — lớp màu khi rê chuột (`sflow-lift`) phải nằm cùng phần tử có nền, không thì bị nền che.
 */
function MetricCard({ title, level = 'normal', to, children, testId }: MetricCardProps) {
  const { token } = theme.useToken();
  const borderColors: Record<MetricLevel, string> = { normal: token.colorBorderSecondary, warning: token.colorWarning, error: token.colorError };
  const boxStyle = { height: '100%', border: `1px solid ${borderColors[level]}`, borderRadius: token.borderRadiusLG, background: token.colorBgContainer };
  const body = (
    <Flex
      vertical
      gap={token.marginXS}
      data-testid={testId}
      data-level={level}
      style={to ? { height: '100%', padding: token.padding } : { ...boxStyle, padding: token.padding }}
    >
      <Typography.Text type="secondary" strong style={{ textTransform: 'uppercase', fontSize: token.fontSizeSM }}>
        {title}
      </Typography.Text>
      {children}
    </Flex>
  );
  if (!to) return body;
  return (
    <TransitionLink to={to} className="sflow-lift" style={{ ...boxStyle, display: 'block', color: 'inherit' }}>
      {body}
    </TransitionLink>
  );
}

/** Con số lớn của một ô. */
function BigNumber({ children }: { children: ReactNode }) {
  const { token } = theme.useToken();
  return <span style={{ fontSize: token.fontSizeHeading3, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{children}</span>;
}

/**
 * Số câu hỏi đã hỏi trong tháng, cộng từ số liệu từng ngày — gồm cả câu hỏi bằng khoá riêng. Khác `aiCallUsed`: số đó
 * là bộ đếm hạn mức của gói, chỉ tăng khi hỏi bằng khoá nền tảng.
 */
function questionsAsked(usage: AiUsage): number {
  return usage.daily.reduce((sum, day) => sum + day.calls, 0);
}

/**
 * Ô lượt hỏi trong tháng: thanh so với hạn mức, ngày đặt lại. Dùng khoá riêng thì số lớn là số câu đã hỏi thật trong
 * tháng (khớp biểu đồ theo ngày), ghi không tính vào hạn mức, kèm số lượt đã tính vào gói khi có câu hỏi bằng khoá nền tảng.
 */
function CallsCard({ usage }: { usage: AiUsage }) {
  const { t } = useTranslation('i_assistant');
  const language = currentLanguage();
  const usesOwnKey = usage.keyMode === 'TENANT_KEY';
  const percent = usesOwnKey ? null : usagePercent(usage.aiCallUsed, usage.aiCallLimit);
  const level = levelOf(percent);
  return (
    <MetricCard title={t('usage.calls')} level={level} testId="usage-calls">
      {usesOwnKey ? (
        <>
          <BigNumber><CountUp value={questionsAsked(usage)} format={(current) => formatNumber(current, language)} /></BigNumber>
          <Typography.Text type="secondary">{t('usage.ownKeyCalls')}</Typography.Text>
          {usage.aiCallUsed > 0 ? (
            <Typography.Text type="secondary" data-testid="usage-counted-calls">
              {t('usage.ownKeyCountedCalls', { calls: formatNumber(usage.aiCallUsed, language) })}
            </Typography.Text>
          ) : null}
        </>
      ) : (
        <UsageBar
          label={percent !== null && percent >= USAGE_WARNING_PERCENT ? `⚠ ${percent}%` : t('usage.thisMonth')}
          usedText={formatNumber(usage.aiCallUsed, language)}
          limitText={usage.aiCallLimit === null ? null : formatNumber(usage.aiCallLimit, language)}
          percent={percent}
          unlimitedText={t('knowledge.unlimited')}
          overText={t('knowledge.over')}
        />
      )}
      <Typography.Text type="secondary">{t('usage.resetOn', { date: formatDate(usage.resetDate) })}</Typography.Text>
      {level === 'error' ? (
        <Typography.Text type="danger">
          <MessageText code="MSG-44" params={{ tenGoi: usage.packageName, hanMuc: formatNumber(usage.aiCallLimit ?? 0, language) }} />
        </Typography.Text>
      ) : null}
    </MetricCard>
  );
}

/** Nội dung trang khi đã có số liệu. */
function UsageView({ usage }: { usage: AiUsage }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const isTenantAdmin = useSessionStore((state) => state.isTenantAdmin);
  const language = currentLanguage();
  const libraryPath = screenPath('SCR-61');
  const chunkPercent = usagePercent(usage.chunkUsed, usage.chunkLimit);
  const warnings = usageWarnings({ ...usage, usesOwnKey: usage.keyMode === 'TENANT_KEY' });
  const storageLimitText = usage.storageLimitGb === null ? t('knowledge.unlimited') : `${formatNumber(usage.storageLimitGb, language)} GB`;
  const chartData: DailyBarPoint[] = usage.daily.map((day) => ({ label: day.date.slice(8, 10), title: formatDate(day.date), value: day.calls }));
  const peak = usage.daily.reduce<{ date: string; calls: number } | null>((best, day) => (best === null || day.calls > best.calls ? day : best), null);
  // Tổng lấy từ chính các cột của biểu đồ — bộ đếm của gói không gồm câu hỏi bằng khoá riêng
  const chartSummary = t('usage.chartSummary', { total: formatNumber(questionsAsked(usage), language), peakDate: peak ? formatDate(peak.date) : '—', peak: formatNumber(peak?.calls ?? 0, language) });

  return (
    <Flex vertical gap={token.marginMD}>
      {usage.platformDailyLimitReached ? <Alert type="warning" showIcon message={<MessageText code="MSG-122" params={{ gioDatLai: formatDateTime(usage.platformResetAt ?? '') }} />} /> : null}
      <SectionCard>
        <Flex justify="space-between" align="center" wrap gap={token.marginSM}>
          <Typography.Text data-testid="usage-key-mode">
            {t('usage.keySource')}: <strong>{t(`usage.keyMode.${usage.keyMode}`)}</strong>
          </Typography.Text>
          <TransitionLink to={screenPath('SCR-63')}>{t('usage.configureKey')}</TransitionLink>
        </Flex>
      </SectionCard>
      <Row gutter={[token.margin, token.margin]}>
        <Col xs={24} lg={12}>
          <CallsCard usage={usage} />
        </Col>
        <Col xs={24} lg={12}>
          <MetricCard title={t('usage.chunks')} level={levelOf(chunkPercent)} to={libraryPath} testId="usage-chunks">
            <UsageBar
              label={chunkPercent !== null ? `${chunkPercent}%` : t('usage.chunks')}
              usedText={formatNumber(usage.chunkUsed, language)}
              limitText={usage.chunkLimit === null ? null : formatNumber(usage.chunkLimit, language)}
              percent={chunkPercent}
              unlimitedText={t('knowledge.unlimited')}
              overText={t('knowledge.over')}
            />
            <Typography.Text type="secondary">{t('usage.chunkRule')}</Typography.Text>
          </MetricCard>
        </Col>
        <Col xs={24} lg={12}>
          <MetricCard title={t('usage.documents')} to={libraryPath} testId="usage-documents">
            <BigNumber><CountUp value={usage.documentTotal} format={(current) => formatNumber(current, language)} /></BigNumber>
            <Typography.Text type="secondary">
              {t('usage.documentBreakdown', { indexed: usage.documentIndexed, processing: usage.documentProcessing, failed: usage.documentFailed })}
            </Typography.Text>
          </MetricCard>
        </Col>
        <Col xs={24} lg={12}>
          <MetricCard title={t('usage.storage')} testId="usage-storage">
            <BigNumber><CountUp value={usage.knowledgeStorageMb} format={(current) => formatNumber(current, language, 1)} /> MB</BigNumber>
            <Typography.Text type="secondary">{t('usage.storageShared', { limit: storageLimitText })}</Typography.Text>
          </MetricCard>
        </Col>
      </Row>
      <SectionCard title={t('usage.tokensTitle')}>
        <Flex vertical gap={token.marginSM}>
          <Typography.Text data-testid="usage-tokens">
            {t('usage.tokens', { total: formatNumber(usage.tokenTotal, language), average: formatNumber(usage.tokenAveragePerCall, language) })}
          </Typography.Text>
          <Typography.Text type="secondary">{t('usage.callsPerDay')}</Typography.Text>
          {chartData.length > 0 ? <DailyBarChart data={chartData} valueLabel={t('usage.calls')} summary={chartSummary} formatValue={(value) => formatNumber(value, language)} /> : null}
        </Flex>
      </SectionCard>
      <UsageWarningBanners warnings={warnings} packageName={usage.packageName} link={isTenantAdmin ? { to: screenPath('SCR-66'), label: t('usage.viewPlan') } : null} />
    </Flex>
  );
}

/** Trang Mức dùng trợ lý và hạn mức tri thức. */
export function AssistantUsagePage() {
  const { t } = useTranslation('i_assistant');
  const [month, setMonth] = useState('');
  const usage = useAiUsage(month);
  const data = usage.data;
  const monthOptions = (data?.months ?? []).map((value) => ({ value, label: value }));

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-69')}
        description={t('usage.description')}
        extra={
          data ? (
            <Flex align="center" gap={8}>
              <Typography.Text>{t('usage.period')}</Typography.Text>
              <Select<string> aria-label={t('usage.period')} value={data.month} onChange={setMonth} options={monthOptions} style={{ width: MONTH_SELECT_WIDTH }} />
            </Flex>
          ) : null
        }
      />
      <QueryStateView isLoading={usage.isLoading} error={data ? null : usage.error} onRetry={() => void usage.refetch()}>
        {data && !data.hasData ? <EmptyState description={t('usage.noData', { month: data.month })} /> : null}
        {data?.hasData ? <UsageView usage={data} /> : null}
        {!data ? <Skeleton active /> : null}
      </QueryStateView>
    </PageContainer>
  );
}
