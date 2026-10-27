/**
 * Trang Bảng điều khiển nền tảng — màn đầu tiên của quản trị viên nền tảng: bốn thẻ số của kỳ (doanh nghiệp, đang hoạt
 * động, doanh thu, hoá đơn chưa thu), khối "Cần xử lý ngay" (khởi tạo lỗi, vượt hạn mức, cấu trúc cũ) và doanh nghiệp sắp
 * hết hạn — hai khối này luôn theo hiện tại, không đổi theo kỳ — cùng biểu đồ doanh thu 12 tháng và doanh nghiệp theo gói.
 * Kỳ nằm trên địa chỉ trang. Số liệu lấy qua hook ở reportQueries.ts.
 */
import { CheckCircleFilled, WarningFilled } from '@ant-design/icons';
import { Button, Col, DatePicker, Flex, Row, Space, Tag, theme, Typography } from 'antd';
import dayjs from 'dayjs';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { SeriesBarChart } from '@/components/chart/SeriesBarChart';
import { ShareDonutChart } from '@/components/chart/ShareDonutChart';
import { StatCard } from '@/components/data-table/StatCard';
import { useTableParams } from '@/components/data-table/useTableParams';
import { EmptyState } from '@/components/feedback/EmptyState';
import { CountUp } from '@/components/motion/CountUp';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { useStaggerReveal } from '@/components/motion/useStaggerReveal';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { quickRange } from '@/components/report/reportRange';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { currentLanguage } from '@/lib/i18n/i18n';
import { TENANT_STATUSES } from '@/types/enums';
import { formatMonth } from '@/utils/format/dateTime';
import { formatNumber, formatVnd } from '@/utils/format/number';
import { formatQuotaValue } from '@/utils/format/quota';

import { usePlatformDashboard, useRevenueReport } from '../api/reportQueries';
import { ReportBlock } from '../components/ReportBlock';
import type { PlatformDashboard } from '../types/platformReport';
import { formatCompactVnd, formatPercent, shortMonth } from '../utils/reportFormat';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { month: 'text' } as const;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
/** Số dòng tối đa của mỗi danh sách cảnh báo. */
const ALERT_ROWS = 5;
const MONTH_PICKER_WIDTH = 160;

/** Tháng hiện tại `yyyy-MM`. */
function thisMonth(): string {
  return dayjs().format('YYYY-MM');
}

/** Một dòng cảnh báo bấm được: tên doanh nghiệp, chi tiết. */
function AlertRow({ to, name, detail }: { to: string; name: string; detail: ReactNode }) {
  return (
    <TransitionLink to={to} data-testid="alert-row" style={{ display: 'block', color: 'inherit' }}>
      <Typography.Text strong>{name}</Typography.Text>
      <Typography.Text type="secondary"> · {detail}</Typography.Text>
    </TransitionLink>
  );
}

/** Props của `AlertGroup`. */
interface AlertGroupProps {
  /** Câu tiêu đề, đã kèm số doanh nghiệp. */
  title: string;
  /** Địa chỉ "Xem tất cả". */
  viewAllTo: string;
  /** Các dòng (đã cắt còn tối đa 5). */
  children: ReactNode;
  /** Khoá kiểm thử. */
  testId: string;
}

/** Một nhóm cảnh báo: tiêu đề có số, tối đa 5 dòng, liên kết "Xem tất cả". */
function AlertGroup({ title, viewAllTo, children, testId }: AlertGroupProps) {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={token.marginXXS} data-testid={testId}>
      <Flex justify="space-between" align="baseline">
        <Typography.Text strong>
          <WarningFilled style={{ color: token.colorWarning, marginRight: token.marginXS }} />
          {title}
        </Typography.Text>
        <TransitionLink to={viewAllTo}>{t('platform.viewAll')}</TransitionLink>
      </Flex>
      <Flex vertical gap={token.marginXXS} style={{ paddingLeft: token.paddingLG }}>
        {children}
      </Flex>
    </Flex>
  );
}

/** Khối "Cần xử lý ngay": ba nhóm cảnh báo; không có gì thì dấu tích và câu "không có vấn đề". */
function AttentionList({ dashboard }: { dashboard: PlatformDashboard }) {
  const { t } = useTranslation(['h_report', 'a_platform']);
  const { token } = theme.useToken();
  const language = currentLanguage();
  const { provisionFailed, overQuota, outdatedSchema } = dashboard.alerts;
  if (provisionFailed.length + overQuota.length + outdatedSchema.length === 0) {
    return (
      <Flex align="center" gap={token.marginSM} data-testid="no-attention">
        <CheckCircleFilled style={{ color: token.colorSuccess, fontSize: token.fontSizeLG }} />
        <Typography.Text>{t('platform.noAttention')}</Typography.Text>
      </Flex>
    );
  }
  const unlimited = t('a_platform:quota.unlimited');
  return (
    <Flex vertical gap={token.marginMD}>
      {provisionFailed.length > 0 ? (
        <AlertGroup title={t('platform.provisionFailed', { count: provisionFailed.length })} viewAllTo={`${pathOf('SCR-13')}?status=PROVISION_FAILED`} testId="alert-provision">
          {provisionFailed.slice(0, ALERT_ROWS).map((row) => (
            <AlertRow key={row.tenantId} to={pathOf('SCR-15', { tenantId: row.tenantId })} name={row.tenantName} detail={row.error ?? t('platform.noErrorText')} />
          ))}
        </AlertGroup>
      ) : null}
      {overQuota.length > 0 ? (
        <AlertGroup title={t('platform.overQuota', { count: overQuota.length })} viewAllTo={pathOf('SCR-21')} testId="alert-quota">
          {overQuota.slice(0, ALERT_ROWS).map((row) => {
            const detail = row.items
              .map((item) => `${t(`a_platform:quota.short.${item.key}`)} ${formatQuotaValue(item.key, item.used, language, unlimited)}/${formatQuotaValue(item.key, item.limit, language, unlimited)}`)
              .join(' · ');
            const level = row.level === 'EXCEEDED' ? t('platform.exceeded') : t('platform.near');
            return <AlertRow key={row.tenantId} to={`${pathOf('SCR-21')}?q=${encodeURIComponent(row.tenantCode)}`} name={row.tenantName} detail={`${level} — ${detail}`} />;
          })}
        </AlertGroup>
      ) : null}
      {outdatedSchema.length > 0 ? (
        <AlertGroup title={t('platform.outdatedSchema', { count: outdatedSchema.length })} viewAllTo={pathOf('SCR-22')} testId="alert-schema">
          {outdatedSchema.slice(0, ALERT_ROWS).map((row) => (
            <AlertRow
              key={row.tenantId}
              to={`${pathOf('SCR-22')}?tenantId=${row.tenantId}`}
              name={row.tenantName}
              detail={t('platform.schemaVersion', { version: row.schemaVersion ?? '—' })}
            />
          ))}
        </AlertGroup>
      ) : null}
    </Flex>
  );
}

/** Khối doanh nghiệp sắp hết hạn trong 30 ngày, gần hạn trước. */
function ExpiringList({ dashboard }: { dashboard: PlatformDashboard }) {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const rows = dashboard.alerts.expiringSoon;
  if (rows.length === 0) return <Typography.Text type="secondary">{t('platform.noExpiring')}</Typography.Text>;
  return (
    <Flex vertical gap={token.marginXXS} data-testid="expiring-list">
      {rows.slice(0, ALERT_ROWS).map((row) => (
        <AlertRow key={row.tenantId} to={pathOf('SCR-16', { tenantId: row.tenantId })} name={row.tenantName} detail={t('platform.daysLeft', { count: row.daysLeft })} />
      ))}
      <TransitionLink to={`${pathOf('SCR-13')}?expire=within30`}>{t('platform.viewAll')}</TransitionLink>
    </Flex>
  );
}

/** Câu tăng giảm doanh thu so với kỳ trước. */
function revenueChangeText(dashboard: PlatformDashboard, t: (key: string, options?: Record<string, unknown>) => string): string {
  if (dashboard.previousRevenue === 0) return t('platform.noPreviousRevenue');
  const change = ((dashboard.revenue - dashboard.previousRevenue) / dashboard.previousRevenue) * 100;
  const rounded = Math.round(change * 10) / 10;
  const value = formatPercent(Math.abs(rounded), currentLanguage());
  return rounded >= 0 ? t('platform.revenueUp', { value }) : t('platform.revenueDown', { value });
}

/** Bốn thẻ số của kỳ và dòng số doanh nghiệp theo bảy trạng thái. */
function SummaryCards({ dashboard }: { dashboard: PlatformDashboard }) {
  const { t } = useTranslation(['h_report', 'a_platform']);
  const { token } = theme.useToken();
  const language = currentLanguage();
  const { byStatus } = dashboard;
  return (
    <Flex vertical gap={token.marginSM}>
      <Row gutter={[token.margin, token.margin]}>
        <Col span={6}>
          <StatCard
            testId="card-tenants"
            to={pathOf('SCR-13')}
            label={t('platform.tenantTotal')}
            value={<CountUp value={dashboard.tenantTotal} format={(current) => formatNumber(current, language)} />}
            hint={t('platform.newInPeriod', { count: dashboard.newInPeriod })}
          />
        </Col>
        <Col span={6}>
          <StatCard
            testId="card-active"
            to={`${pathOf('SCR-13')}?status=ACTIVE`}
            label={t('platform.active')}
            value={<CountUp value={byStatus.ACTIVE} format={(current) => formatNumber(current, language)} />}
            tone="success"
            hint={t('platform.activeHint', { suspended: byStatus.SUSPENDED, expired: byStatus.EXPIRED })}
          />
        </Col>
        <Col span={6}>
          <StatCard testId="card-revenue" to={pathOf('SCR-26')} label={t('platform.revenue')} value={<CountUp value={dashboard.revenue} format={(current) => formatVnd(current, language)} />} hint={revenueChangeText(dashboard, t)} />
        </Col>
        <Col span={6}>
          <StatCard
            testId="card-outstanding"
            to={`${pathOf('SCR-17')}?status=PENDING&status=PROCESSING&status=FAILED`}
            label={t('platform.outstanding')}
            value={<CountUp value={dashboard.outstanding.count} format={(current) => formatNumber(current, language)} />}
            tone={dashboard.outstanding.count > 0 ? 'warning' : undefined}
            hint={formatVnd(dashboard.outstanding.amount, language)}
          />
        </Col>
      </Row>
      <Space size={[token.marginXS, token.marginXS]} wrap data-testid="status-breakdown">
        <Typography.Text type="secondary">{t('platform.byStatus')}</Typography.Text>
        {TENANT_STATUSES.map((status) => (
          <Tag key={status} bordered={false}>
            {t(`a_platform:tenantStatus.${status}`)}: {byStatus[status]}
          </Tag>
        ))}
      </Space>
    </Flex>
  );
}

/** Biểu đồ doanh thu 12 tháng gần nhất — khối riêng, tải độc lập với phần còn lại. */
function RevenueTrend() {
  const { t } = useTranslation('h_report');
  const language = currentLanguage();
  const range = useMemo(() => quickRange('last12Months', 'day'), []);
  const revenue = useRevenueReport(range);
  const months = revenue.data?.byMonth ?? [];
  const total = months.reduce((sum, row) => sum + row.amount, 0);
  return (
    <ReportBlock
      title={t('platform.revenueTrend')}
      extra={<TransitionLink to={pathOf('SCR-26')}>{t('platform.openRevenueReport')}</TransitionLink>}
      isLoading={revenue.isLoading}
      isRefreshing={revenue.isPlaceholderData}
      error={revenue.data ? null : revenue.error}
      onRetry={() => void revenue.refetch()}
      testId="block-revenue-trend"
    >
      <SeriesBarChart
        groups={months.map((row) => ({ key: row.month, label: shortMonth(row.month), title: formatMonth(row.month), values: { amount: row.amount } }))}
        series={[{ key: 'amount', label: t('platform.revenue') }]}
        summary={t('platform.revenueTrendSummary', { total: formatVnd(total, language) })}
        formatValue={(value) => formatCompactVnd(value, language, t)}
      />
    </ReportBlock>
  );
}

/** Trang Bảng điều khiển nền tảng. */
export function PlatformDashboardPage() {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const defaults = useMemo(() => ({ month: thisMonth() }), []);
  const params = useTableParams(FILTERS, { defaults });
  const monthParam = params.filters.month ?? defaults.month;
  const month = MONTH_PATTERN.test(monthParam) && monthParam <= defaults.month ? monthParam : defaults.month;
  const query = useMemo(() => ({ from: `${month}-01`, to: dayjs(`${month}-01`).endOf('month').format('YYYY-MM-DD') }), [month]);
  const dashboard = usePlatformDashboard(query);
  const data = dashboard.data;
  const firstMonth = data?.firstMonth ?? null;
  const blockError = data ? null : dashboard.error;
  const retry = () => void dashboard.refetch();
  // Các khối hiện lệch nhịp khi số liệu về lần đầu; đổi tháng sau đó không chạy lại
  const blocksRef = useStaggerReveal<HTMLDivElement>(data !== undefined);
  const hasTenants = (data?.tenantTotal ?? 0) > 0;

  return (
    <PageContainer>
      <PageHeader
        title={t('screens.SCR-10')}
        splitTitle
        description={t('platform.description')}
        extra={
          <Flex align="center" gap={token.marginXS}>
            <Typography.Text>{t('platform.period')}</Typography.Text>
            <DatePicker
              picker="month"
              aria-label={t('platform.period')}
              format="MM/YYYY"
              allowClear={false}
              value={dayjs(`${month}-01`)}
              disabledDate={(current) => current.isAfter(dayjs(), 'month') || (firstMonth !== null && current.format('YYYY-MM') < firstMonth)}
              onChange={(value) => params.setFilters({ month: value ? value.format('YYYY-MM') : undefined })}
              style={{ width: MONTH_PICKER_WIDTH }}
            />
          </Flex>
        }
      />
      <Flex vertical gap={token.marginMD} ref={blocksRef}>
        <ReportBlock isLoading={dashboard.isLoading} isRefreshing={dashboard.isPlaceholderData} error={blockError} onRetry={retry} testId="block-summary">
          {data ? <SummaryCards dashboard={data} /> : null}
        </ReportBlock>
        <Row gutter={[token.margin, token.margin]}>
          <Col span={16}>
            <ReportBlock title={t('platform.attention')} isLoading={dashboard.isLoading} isRefreshing={dashboard.isPlaceholderData} error={blockError} onRetry={retry} testId="block-attention">
              {data && !hasTenants ? (
                <EmptyState
                  description={t('platform.noTenants')}
                  action={
                    <Button type="primary" onClick={() => navigate(pathOf('SCR-14'))}>
                      {t('platform.provisionFirst')}
                    </Button>
                  }
                />
              ) : null}
              {data && hasTenants ? <AttentionList dashboard={data} /> : null}
            </ReportBlock>
          </Col>
          <Col span={8}>
            <ReportBlock title={t('platform.expiring')} isLoading={dashboard.isLoading} isRefreshing={dashboard.isPlaceholderData} error={blockError} onRetry={retry} testId="block-expiring">
              {data ? <ExpiringList dashboard={data} /> : null}
            </ReportBlock>
          </Col>
        </Row>
        <Row gutter={[token.margin, token.margin]}>
          <Col span={14}>
            <RevenueTrend />
          </Col>
          <Col span={10}>
            <ReportBlock title={t('platform.byPackage')} isLoading={dashboard.isLoading} isRefreshing={dashboard.isPlaceholderData} error={blockError} onRetry={retry} testId="block-by-package">
              {data && data.tenantsByPackage.length > 0 ? (
                <ShareDonutChart
                  testId="package-share"
                  slices={data.tenantsByPackage.map((row) => ({ key: String(row.packageId), label: row.packageName, value: row.count }))}
                  otherLabel={t('chart.other')}
                  summary={t('platform.byPackageSummary', { count: data.tenantTotal })}
                  formatValue={(value) => formatNumber(value, language)}
                />
              ) : null}
              {data && data.tenantsByPackage.length === 0 ? <EmptyState /> : null}
            </ReportBlock>
          </Col>
        </Row>
      </Flex>
    </PageContainer>
  );
}
