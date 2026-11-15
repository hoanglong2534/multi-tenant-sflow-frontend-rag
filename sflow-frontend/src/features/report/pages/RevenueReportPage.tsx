/**
 * Trang Báo cáo doanh thu nền tảng: chọn khoảng ngày (mặc định 12 tháng gần nhất, tối đa 36 tháng) và gói; bốn thẻ số
 * (doanh thu chỉ tính hoá đơn đã thu, số hoá đơn đã thu, tổng chưa thu, số hoá đơn quá hạn), biểu đồ doanh thu theo tháng
 * — bấm một cột thì bảng hoá đơn chưa thu thu về tháng đó —, biểu đồ theo gói và bảng hoá đơn chưa thu. Xuất đúng dữ liệu
 * đang xem. Bộ lọc nằm trên địa chỉ trang; số liệu lấy qua hook ở reportQueries.ts.
 */
import { CheckCircleFilled } from '@ant-design/icons';
import { Button, Col, Flex, Row, Select, Table, Tag, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { SeriesBarChart } from '@/components/chart/SeriesBarChart';
import { ShareDonutChart } from '@/components/chart/ShareDonutChart';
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
import { isValidReportRange, quickRange, widestRange, type ReportRange } from '@/components/report/reportRange';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDate, formatMonth } from '@/utils/format/dateTime';
import { formatNumber, formatVnd } from '@/utils/format/number';

import { platformReportApi } from '../api/platformReportApi';
import { useRevenueReport } from '../api/reportQueries';
import { ReportBlock } from '../components/ReportBlock';
import type { RevenueQuery, RevenueReport, UnpaidInvoiceRow } from '../types/platformReport';
import { formatCompactVnd, shortMonth } from '../utils/reportFormat';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { from: 'text', to: 'text', pkg: 'list', month: 'text' } as const;
/** Khoảng dài nhất, tháng — theo tài liệu đặc tả màn. */
const MAX_MONTHS = 36;
const UNPAID_PAGE_SIZE = 20;
const FILTER_WIDTH = 240;

/** Cột của bảng hoá đơn chưa thu. */
function useUnpaidColumns(): ColumnsType<UnpaidInvoiceRow> {
  const { t } = useTranslation('h_report');
  const language = currentLanguage();
  return [
    {
      key: 'invoiceNo',
      title: t('revenue.col.invoiceNo'),
      render: (_, row) => <TransitionLink to={pathOf('SCR-18', { invoiceId: row.invoiceId })}>{row.invoiceNo}</TransitionLink>,
    },
    { key: 'tenant', title: t('revenue.col.tenant'), dataIndex: 'tenantName' },
    { key: 'amount', title: t('revenue.col.amount'), align: 'right', render: (_, row) => formatVnd(row.amount, language) },
    { key: 'dueDate', title: t('revenue.col.dueDate'), render: (_, row) => formatDate(row.dueDate) },
    {
      key: 'overdueDays',
      title: t('revenue.col.overdueDays'),
      align: 'right',
      sorter: (a, b) => a.overdueDays - b.overdueDays,
      defaultSortOrder: 'descend',
      render: (_, row) =>
        row.overdueDays > 0 ? <Typography.Text type="danger">{t('revenue.overdueDays', { count: row.overdueDays })}</Typography.Text> : t('revenue.notDue'),
    },
  ];
}

/** Props của `RevenueView`. */
interface RevenueViewProps {
  /** Số liệu báo cáo. */
  report: RevenueReport;
  /** Tháng đang lọc bảng chưa thu; `null` = cả khoảng. */
  month: string | null;
  /** Chọn tháng lọc bảng chưa thu. */
  onMonthChange: (month: string | null) => void;
}

/** Thẻ số, hai biểu đồ, bảng hoá đơn chưa thu. */
function RevenueView({ report, month, onMonthChange }: RevenueViewProps) {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const columns = useUnpaidColumns();
  const { summary } = report;
  const monthOptions = [{ value: '', label: t('revenue.allMonths') }, ...report.byMonth.map((row) => ({ value: row.month, label: formatMonth(row.month) }))];

  return (
    <Flex vertical gap={token.marginMD}>
      <Row gutter={[token.margin, token.margin]}>
        <Col span={6}>
          <StatCard testId="card-collected" label={t('revenue.collected')} value={<CountUp value={summary.collected} format={(current) => formatVnd(current, language)} />} tone="success" />
        </Col>
        <Col span={6}>
          <StatCard testId="card-paid-count" label={t('revenue.paidCount')} value={<CountUp value={summary.paidCount} format={(current) => formatNumber(current, language)} />} />
        </Col>
        <Col span={6}>
          <StatCard testId="card-outstanding" label={t('revenue.outstanding')} value={<CountUp value={summary.outstanding} format={(current) => formatVnd(current, language)} />} tone={summary.outstanding > 0 ? 'warning' : undefined} />
        </Col>
        <Col span={6}>
          <StatCard testId="card-overdue" label={t('revenue.overdueCount')} value={<CountUp value={summary.overdueCount} format={(current) => formatNumber(current, language)} />} tone={summary.overdueCount > 0 ? 'error' : undefined} />
        </Col>
      </Row>
      <Row gutter={[token.margin, token.margin]}>
        <Col span={14}>
          <SectionCard title={t('revenue.byMonth')}>
            <SeriesBarChart
              groups={report.byMonth.map((row) => ({ key: row.month, label: shortMonth(row.month), title: formatMonth(row.month), values: { amount: row.amount } }))}
              series={[{ key: 'amount', label: t('revenue.collected') }]}
              summary={t('revenue.byMonthSummary', { total: formatVnd(summary.collected, language) })}
              formatValue={(value) => formatCompactVnd(value, language, t)}
              onGroupClick={(key) => onMonthChange(key === month ? null : key)}
              activeKey={month}
            />
          </SectionCard>
        </Col>
        <Col span={10}>
          <SectionCard title={t('revenue.byPackage')}>
            {report.byPackage.length > 0 ? (
              <ShareDonutChart
                testId="revenue-by-package"
                slices={report.byPackage.map((row) => ({ key: String(row.packageId), label: row.packageName, value: row.amount }))}
                otherLabel={t('chart.other')}
                summary={t('revenue.byPackageSummary', { count: report.byPackage.length })}
                formatValue={(value) => formatVnd(value, language)}
              />
            ) : (
              <EmptyState description={t('revenue.noPaid')} />
            )}
          </SectionCard>
        </Col>
      </Row>
      <SectionCard
        title={t('revenue.unpaidTitle')}
        extra={
          <Flex align="center" gap={token.marginXS}>
            {month ? (
              <Tag closable onClose={() => onMonthChange(null)} data-testid="month-chip">
                {t('revenue.monthChip', { month: formatMonth(month) })}
              </Tag>
            ) : null}
            <Select<string>
              aria-label={t('revenue.monthFilter')}
              value={month ?? ''}
              options={monthOptions}
              onChange={(value) => onMonthChange(value || null)}
              style={{ width: FILTER_WIDTH }}
            />
          </Flex>
        }
      >
        {report.unpaidInvoices.length === 0 ? (
          <Flex align="center" gap={token.marginSM} data-testid="no-debt">
            <CheckCircleFilled style={{ color: token.colorSuccess }} />
            <Typography.Text>{t('revenue.noDebt')}</Typography.Text>
          </Flex>
        ) : (
          <Table<UnpaidInvoiceRow>
            rowKey="invoiceId"
            size="middle"
            columns={columns}
            dataSource={report.unpaidInvoices}
            pagination={{ pageSize: UNPAID_PAGE_SIZE, hideOnSinglePage: true, showSizeChanger: false }}
            onRow={(row) => ({ onClick: () => navigate(pathOf('SCR-18', { invoiceId: row.invoiceId })), style: { cursor: 'pointer' } })}
            data-testid="unpaid-table"
          />
        )}
      </SectionCard>
    </Flex>
  );
}

/** Trang Báo cáo doanh thu nền tảng. */
export function RevenueReportPage() {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const defaults = useMemo(() => quickRange('last12Months', 'day'), []);
  const params = useTableParams(FILTERS, { defaults });
  const range: ReportRange = { from: params.filters.from ?? defaults.from, to: params.filters.to ?? defaults.to };
  const isValid = isValidReportRange(range, 'day', MAX_MONTHS);
  const packageIds = params.filters.pkg.map(Number).filter(Number.isInteger);
  const month = params.filters.month ?? null;
  const query: RevenueQuery = { ...range, packageId: packageIds, month: month ?? undefined };
  const report = useRevenueReport(query, isValid);
  const data = report.data;
  const packageOptions = (data?.packages ?? []).map((option) => ({ value: option.id, label: option.name }));
  const isEmpty = data !== undefined && data.summary.invoiceCount === 0;

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-26')}
        description={t('revenue.description')}
        extra={<ExportButton disabled={!isValid} onExport={() => platformReportApi.exportRevenue(query)} />}
      />
      <Flex vertical gap={token.marginMD}>
        <SectionCard>
          <Flex gap={token.marginMD} align="flex-start" wrap>
            <ReportRangePicker
              value={range}
              onChange={(next) => params.setFilters({ from: next.from, to: next.to, month: undefined })}
              unit="day"
              maxMonths={MAX_MONTHS}
              ariaLabel={t('filter.range')}
            />
            <Select<number[]>
              mode="multiple"
              optionFilterProp="label"
              aria-label={t('filter.package')}
              placeholder={t('filter.package')}
              value={packageIds}
              options={packageOptions}
              onChange={(values) => params.setFilters({ pkg: values.map(String), month: undefined })}
              maxTagCount="responsive"
              style={{ minWidth: FILTER_WIDTH }}
            />
          </Flex>
        </SectionCard>
        {isValid ? (
          <ReportBlock isLoading={report.isLoading} isRefreshing={report.isPlaceholderData} error={data ? null : report.error} onRetry={() => void report.refetch()} testId="revenue-report">
            {isEmpty ? (
              <EmptyState
                description={t('revenue.empty')}
                action={<Button onClick={() => params.setFilters({ ...widestRange('day', MAX_MONTHS), month: undefined })}>{t('filter.widenRange')}</Button>}
              />
            ) : null}
            {data && !isEmpty ? <RevenueView report={data} month={month} onMonthChange={(next) => params.setFilters({ month: next ?? undefined })} /> : null}
          </ReportBlock>
        ) : null}
      </Flex>
    </PageContainer>
  );
}
