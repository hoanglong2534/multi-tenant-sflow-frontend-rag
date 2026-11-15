/**
 * Trang Báo cáo tăng trưởng doanh nghiệp: chọn khoảng tháng (mặc định 12 tháng gần nhất, tối đa 36) và gói; năm thẻ số
 * (mới, hết hạn, chấm dứt, gia hạn, tỷ lệ giữ chân), biểu đồ cột bốn chuỗi theo tháng và bảng theo tháng. Bấm một tháng —
 * trên biểu đồ hay trong bảng — mở danh sách doanh nghiệp tạo trong tháng đó. Dưới 2 tháng có doanh nghiệp hoạt động thì
 * báo chưa đủ dữ liệu. Bộ lọc nằm trên địa chỉ trang; số liệu lấy qua hook ở reportQueries.ts.
 */
import { Col, Flex, Row, Select, Table, theme } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { SeriesBarChart } from '@/components/chart/SeriesBarChart';
import { ExportButton } from '@/components/data-table/ExportButton';
import { StatCard } from '@/components/data-table/StatCard';
import { useTableParams } from '@/components/data-table/useTableParams';
import { EmptyState } from '@/components/feedback/EmptyState';
import { CountUp } from '@/components/motion/CountUp';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { ReportRangePicker } from '@/components/report/ReportRangePicker';
import { isValidReportRange, quickRange, type ReportRange } from '@/components/report/reportRange';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatMonth } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

import { platformReportApi } from '../api/platformReportApi';
import { useGrowthReport } from '../api/reportQueries';
import { ReportBlock } from '../components/ReportBlock';
import type { GrowthMonth, GrowthQuery, GrowthReport } from '../types/platformReport';
import { formatPercent, shortMonth } from '../utils/reportFormat';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { from: 'text', to: 'text', pkg: 'list' } as const;
/** Khoảng dài nhất, tháng — theo tài liệu đặc tả màn. */
const MAX_MONTHS = 36;
/** Cần ít nhất ngần này tháng có doanh nghiệp hoạt động mới dựng biểu đồ. */
const MIN_ACTIVE_MONTHS = 2;
const FILTER_WIDTH = 240;
/** Bốn chuỗi của biểu đồ, theo thứ tự màu. */
const SERIES_KEYS = ['newCount', 'renewedCount', 'expiredCount', 'terminatedCount'] as const;

/** Địa chỉ danh sách doanh nghiệp tạo trong một tháng. */
function tenantsCreatedIn(month: string): string {
  return `${pathOf('SCR-13')}?createdFrom=${month}&createdTo=${month}`;
}

/** Cột của bảng theo tháng. */
function useMonthColumns(): ColumnsType<GrowthMonth> {
  const { t } = useTranslation('h_report');
  const language = currentLanguage();
  const numberCell = (value: number) => formatNumber(value, language);
  return [
    { key: 'month', title: t('growth.col.month'), render: (_, row) => <TransitionLink to={tenantsCreatedIn(row.month)}>{formatMonth(row.month)}</TransitionLink> },
    { key: 'new', title: t('growth.newCount'), align: 'right', render: (_, row) => numberCell(row.newCount) },
    { key: 'expired', title: t('growth.expiredCount'), align: 'right', render: (_, row) => numberCell(row.expiredCount) },
    { key: 'terminated', title: t('growth.terminatedCount'), align: 'right', render: (_, row) => numberCell(row.terminatedCount) },
    { key: 'renewed', title: t('growth.renewedCount'), align: 'right', render: (_, row) => numberCell(row.renewedCount) },
    { key: 'active', title: t('growth.col.activeAtEnd'), align: 'right', render: (_, row) => numberCell(row.activeAtEnd) },
  ];
}

/** Thẻ số, biểu đồ và bảng theo tháng. */
function GrowthView({ report }: { report: GrowthReport }) {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const columns = useMonthColumns();
  const { summary } = report;
  const retentionHint = t('growth.retentionHint', { renewed: summary.renewedCount, due: summary.dueCount });

  return (
    <Flex vertical gap={token.marginMD}>
      <Row gutter={[token.margin, token.margin]} wrap={false}>
        <Col flex={1}>
          <StatCard testId="card-new" label={t('growth.newCount')} value={<CountUp value={summary.newCount} format={(current) => formatNumber(current, language)} />} tone="success" />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-renewed" label={t('growth.renewedCount')} value={<CountUp value={summary.renewedCount} format={(current) => formatNumber(current, language)} />} />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-expired" label={t('growth.expiredCount')} value={<CountUp value={summary.expiredCount} format={(current) => formatNumber(current, language)} />} tone={summary.expiredCount > 0 ? 'warning' : undefined} />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-terminated" label={t('growth.terminatedCount')} value={<CountUp value={summary.terminatedCount} format={(current) => formatNumber(current, language)} />} />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-retention" label={t('growth.retention')} value={summary.retentionRate === null ? formatPercent(null, language) : <CountUp value={summary.retentionRate} format={(current) => formatPercent(current, language)} />} hint={retentionHint} />
        </Col>
      </Row>
      <SectionCard title={t('growth.chartTitle')}>
        <SeriesBarChart
          groups={report.byMonth.map((row) => ({
            key: row.month,
            label: shortMonth(row.month),
            title: formatMonth(row.month),
            values: { newCount: row.newCount, renewedCount: row.renewedCount, expiredCount: row.expiredCount, terminatedCount: row.terminatedCount },
          }))}
          series={SERIES_KEYS.map((key) => ({ key, label: t(`growth.${key}`) }))}
          summary={t('growth.chartSummary', { newCount: summary.newCount, terminated: summary.terminatedCount })}
          formatValue={(value) => formatNumber(value, language)}
          onGroupClick={(month) => navigate(tenantsCreatedIn(month))}
        />
      </SectionCard>
      <SectionCard title={t('growth.tableTitle')}>
        <Table<GrowthMonth> rowKey="month" size="middle" columns={columns} dataSource={report.byMonth} pagination={false} data-testid="growth-table" />
      </SectionCard>
    </Flex>
  );
}

/** Trang Báo cáo tăng trưởng doanh nghiệp. */
export function TenantGrowthReportPage() {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const defaults = useMemo(() => quickRange('last12Months', 'month'), []);
  const params = useTableParams(FILTERS, { defaults });
  const range: ReportRange = { from: params.filters.from ?? defaults.from, to: params.filters.to ?? defaults.to };
  const isValid = isValidReportRange(range, 'month', MAX_MONTHS);
  const packageIds = params.filters.pkg.map(Number).filter(Number.isInteger);
  const query: GrowthQuery = { ...range, packageId: packageIds };
  const report = useGrowthReport(query, isValid);
  const data = report.data;
  const packageOptions = (data?.packages ?? []).map((option) => ({ value: option.id, label: option.name }));
  const hasEnoughData = data !== undefined && data.activeMonths >= MIN_ACTIVE_MONTHS;

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-27')}
        description={t('growth.description')}
        extra={<ExportButton disabled={!isValid} onExport={() => platformReportApi.exportGrowth(query)} />}
      />
      <Flex vertical gap={token.marginMD}>
        <SectionCard>
          <Flex gap={token.marginMD} align="flex-start" wrap>
            <ReportRangePicker value={range} onChange={(next) => params.setFilters(next)} unit="month" maxMonths={MAX_MONTHS} ariaLabel={t('filter.monthRange')} />
            <Select<number[]>
              mode="multiple"
              optionFilterProp="label"
              aria-label={t('filter.package')}
              placeholder={t('filter.package')}
              value={packageIds}
              options={packageOptions}
              onChange={(values) => params.setFilters({ pkg: values.map(String) })}
              maxTagCount="responsive"
              style={{ minWidth: FILTER_WIDTH }}
            />
          </Flex>
        </SectionCard>
        {isValid ? (
          <ReportBlock isLoading={report.isLoading} isRefreshing={report.isPlaceholderData} error={data ? null : report.error} onRetry={() => void report.refetch()} testId="growth-report">
            {data && !hasEnoughData ? <EmptyState description={<span data-testid="growth-not-enough">{t('growth.notEnough')}</span>} /> : null}
            {data && hasEnoughData ? <GrowthView report={data} /> : null}
          </ReportBlock>
        ) : null}
      </Flex>
    </PageContainer>
  );
}
