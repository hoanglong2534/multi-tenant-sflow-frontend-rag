/**
 * Trang Báo cáo thời gian xử lý: chọn khoảng ngày kết thúc (mặc định tháng này, tối đa 24 tháng), mẫu đơn, đơn vị; ba thẻ
 * số (thời gian trung bình toàn đơn, tỷ lệ từ chối, tỷ lệ yêu cầu hiệu chỉnh), bảng theo người xử lý — người có tỷ lệ quá
 * hạn cao nhất lên đầu — và phân bố thời gian xử lý toàn đơn theo bốn khoảng. Không thống kê theo số thứ tự bước vì các
 * đơn có số bước khác nhau. Bấm tên người xử lý hoặc một khoảng mở danh sách đơn đã lọc. Bộ lọc nằm trên địa chỉ trang.
 */
import { WarningFilled } from '@ant-design/icons';
import { Col, Flex, Row, Select, Table, theme, TreeSelect, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { HorizontalBarList } from '@/components/chart/HorizontalBarList';
import { ExportButton } from '@/components/data-table/ExportButton';
import { StatCard } from '@/components/data-table/StatCard';
import { useTableParams } from '@/components/data-table/useTableParams';
import { EmptyState } from '@/components/feedback/EmptyState';
import { CountUp } from '@/components/motion/CountUp';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { DEPARTMENT_TREE_POPUP, managedBranches, toDepartmentOptions } from '@/components/org/departmentOptions';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { ReportRangePicker } from '@/components/report/ReportRangePicker';
import { isValidReportRange, quickRange, type ReportRange } from '@/components/report/reportRange';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useDirectoryDepartmentTree } from '@/lib/directory/orgDirectoryQueries';
import { currentLanguage } from '@/lib/i18n/i18n';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatNumber } from '@/utils/format/number';

import { useProcessingReport } from '../api/reportQueries';
import { tenantReportApi } from '../api/tenantReportApi';
import { ReportBlock } from '../components/ReportBlock';
import type { AssigneeRow, ProcessingReport, ProcessingReportQuery } from '../types/tenantReport';
import { formatDuration, formatPercent } from '../utils/reportFormat';
import { ticketListLink } from '../utils/ticketListLink';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { from: 'text', to: 'text', dept: 'list', form: 'list' } as const;
/** Khoảng dài nhất, tháng. */
const MAX_MONTHS = 24;
/** Từ tỷ lệ quá hạn này (phần trăm) dòng người xử lý được tô cảnh báo. */
const OVERDUE_WARNING_PERCENT = 10;
const ASSIGNEE_PAGE_SIZE = 20;
const FILTER_WIDTH = 220;

/** Đổi danh sách chuỗi trên địa chỉ thành danh sách số, bỏ giá trị sai. */
function toIds(values: string[]): number[] {
  return values.map((value) => Number.parseInt(value, 10)).filter(Number.isInteger);
}

/** Cột bảng theo người xử lý; bấm tên mở danh sách đơn người đó đã xử lý trong khoảng. */
function useAssigneeColumns(linkOf: (row: AssigneeRow) => string): ColumnsType<AssigneeRow> {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const language = currentLanguage();
  return [
    {
      key: 'name',
      title: t('processing.col.assignee'),
      render: (_, row) => (
        <Flex vertical>
          <TransitionLink to={linkOf(row)}>{row.fullName}</TransitionLink>
          {row.onBehalfOf.length > 0 ? (
            <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
              {t('processing.onBehalfOf', { names: row.onBehalfOf.join(', ') })}
            </Typography.Text>
          ) : null}
        </Flex>
      ),
    },
    { key: 'department', title: t('processing.col.department'), render: (_, row) => row.departmentName ?? '—' },
    { key: 'steps', title: t('processing.col.steps'), align: 'right', sorter: (a, b) => a.stepCount - b.stepCount, render: (_, row) => formatNumber(row.stepCount, language) },
    { key: 'hold', title: t('processing.col.avgHold'), align: 'right', sorter: (a, b) => a.avgHoldHours - b.avgHoldHours, render: (_, row) => formatDuration(row.avgHoldHours, t) },
    { key: 'overdue', title: t('processing.col.overdue'), align: 'right', sorter: (a, b) => a.overdueCount - b.overdueCount, render: (_, row) => formatNumber(row.overdueCount, language) },
    {
      key: 'overdueRate',
      title: t('processing.col.overdueRate'),
      align: 'right',
      sorter: (a, b) => a.overdueRate - b.overdueRate,
      defaultSortOrder: 'descend',
      render: (_, row) => {
        const text = formatPercent(row.overdueRate, language);
        if (row.overdueRate < OVERDUE_WARNING_PERCENT) return text;
        return (
          <Typography.Text type="danger" data-testid="overdue-warning">
            {text} <WarningFilled aria-label={t('processing.overdueWarning')} />
          </Typography.Text>
        );
      },
    },
  ];
}

/** Props của `ProcessingView`. */
interface ProcessingViewProps {
  /** Số liệu báo cáo. */
  report: ProcessingReport;
  /** Địa chỉ danh sách đơn của một người xử lý. */
  assigneeLink: (row: AssigneeRow) => string;
  /** Địa chỉ danh sách đơn của một khoảng thời gian xử lý. */
  bucketLink: (bucket: string) => string;
}

/** Thẻ số, bảng theo người xử lý, phân bố. */
function ProcessingView({ report, assigneeLink, bucketLink }: ProcessingViewProps) {
  const { t } = useTranslation(['h_report', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const columns = useAssigneeColumns(assigneeLink);
  const { summary } = report;

  return (
    <Flex vertical gap={token.marginMD}>
      {summary.completedCount === 0 ? (
        <Typography.Text type="secondary" data-testid="no-completed">
          {t('processing.empty')}
        </Typography.Text>
      ) : null}
      <Row gutter={[token.margin, token.margin]}>
        <Col span={8}>
          <StatCard
            testId="card-avg-time"
            label={t('processing.avgTicket')}
            value={formatDuration(summary.avgTicketHours, t)}
            hint={t('processing.completedCount', { count: summary.completedCount })}
          />
        </Col>
        <Col span={8}>
          <StatCard testId="card-reject-rate" label={t('processing.rejectRate')} value={summary.rejectRate === null ? formatPercent(null, language) : <CountUp value={summary.rejectRate} format={(current) => formatPercent(current, language)} />} />
        </Col>
        <Col span={8}>
          <StatCard testId="card-revision-rate" label={t('processing.revisionRate')} value={summary.revisionRate === null ? formatPercent(null, language) : <CountUp value={summary.revisionRate} format={(current) => formatPercent(current, language)} />} />
        </Col>
      </Row>
      <SectionCard title={t('processing.byAssignee')}>
        {report.byAssignee.length === 0 ? (
          <Typography.Text type="secondary" data-testid="no-assignee">
            {t('processing.noSteps')}
          </Typography.Text>
        ) : (
          <Table<AssigneeRow>
            rowKey="userId"
            size="middle"
            columns={columns}
            dataSource={report.byAssignee}
            pagination={{ pageSize: ASSIGNEE_PAGE_SIZE, hideOnSinglePage: true, showSizeChanger: false }}
            data-testid="assignee-table"
          />
        )}
      </SectionCard>
      <SectionCard title={t('processing.distribution')}>
        <HorizontalBarList
          testId="distribution"
          ariaLabel={t('processing.distribution')}
          items={report.distribution.map((row) => ({ key: row.bucket, label: t(`common:durationBucket.${row.bucket}`), value: row.count }))}
          formatValue={(value) => formatNumber(value, language)}
          onSelect={(bucket) => navigate(bucketLink(bucket))}
        />
      </SectionCard>
    </Flex>
  );
}

/** Trang Báo cáo thời gian xử lý. */
export function ProcessingTimeReportPage() {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const canExport = usePermission('REPORT_EXPORT');
  const canViewAll = usePermission('TICKET_VIEW_ALL');
  const managed = useSessionStore((state) => state.managedDepartmentIds);
  const defaults = useMemo(() => quickRange('thisMonth', 'day'), []);
  const params = useTableParams(FILTERS, { defaults });
  const range: ReportRange = { from: params.filters.from ?? defaults.from, to: params.filters.to ?? defaults.to };
  const isValid = isValidReportRange(range, 'day', MAX_MONTHS);
  const departmentIds = toIds(params.filters.dept);
  const query: ProcessingReportQuery = { ...range, departmentId: departmentIds, formCode: params.filters.form };
  const report = useProcessingReport(query, isValid);
  const data = report.data;
  const departments = useDirectoryDepartmentTree();

  const allDepartmentOptions = toDepartmentOptions(departments.data ?? []);
  const departmentOptions = canViewAll ? allDepartmentOptions : managedBranches(allDepartmentOptions, new Set(managed));
  const formOptions = (data?.options.forms ?? []).map((option) => ({ value: option.formCode, label: option.formName }));
  const formIds = params.filters.form.flatMap((code) => data?.options.forms.find((option) => option.formCode === code)?.formId ?? []);
  const listPath = screenPath('SCR-53');
  const commonFilters = { departmentId: departmentIds, formId: formIds };
  const assigneeLink = (row: AssigneeRow) =>
    ticketListLink(listPath, canViewAll, { ...commonFilters, handledBy: row.userId, handledName: row.fullName, handledFrom: range.from, handledTo: range.to });
  const bucketLink = (bucket: string) => ticketListLink(listPath, canViewAll, { ...commonFilters, completedFrom: range.from, completedTo: range.to, duration: bucket });

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-60')}
        description={t('processing.description')}
        extra={canExport ? <ExportButton disabled={!isValid} onExport={() => tenantReportApi.exportProcessingReport(query)} /> : null}
      />
      <Flex vertical gap={token.marginMD}>
        <SectionCard>
          <Flex gap={token.marginMD} align="flex-start" wrap>
            <ReportRangePicker value={range} onChange={(next) => params.setFilters(next)} unit="day" maxMonths={MAX_MONTHS} ariaLabel={t('filter.completedRange')} />
            <Select<string[]>
              mode="multiple"
              optionFilterProp="label"
              aria-label={t('filter.form')}
              placeholder={t('filter.form')}
              value={params.filters.form}
              options={formOptions}
              onChange={(values) => params.setFilters({ form: values })}
              maxTagCount="responsive"
              style={{ minWidth: FILTER_WIDTH }}
            />
            <TreeSelect<number[]> {...DEPARTMENT_TREE_POPUP}
              multiple
              aria-label={t('filter.department')}
              placeholder={t('filter.department')}
              value={departmentIds}
              treeData={departmentOptions}
              treeDefaultExpandAll
              showSearch
              treeNodeFilterProp="title"
              maxTagCount="responsive"
              onChange={(values) => params.setFilters({ dept: (values ?? []).map(String) })}
              style={{ minWidth: FILTER_WIDTH }}
            />
          </Flex>
        </SectionCard>
        {isValid ? (
          <ReportBlock isLoading={report.isLoading} isRefreshing={report.isPlaceholderData} error={data ? null : report.error} onRetry={() => void report.refetch()} testId="processing-report">
            {data && data.summary.completedCount === 0 && data.byAssignee.length === 0 ? (
              <EmptyState description={<span data-testid="processing-empty">{t('processing.empty')}</span>} />
            ) : null}
            {data && (data.summary.completedCount > 0 || data.byAssignee.length > 0) ? <ProcessingView report={data} assigneeLink={assigneeLink} bucketLink={bucketLink} /> : null}
          </ReportBlock>
        ) : null}
      </Flex>
    </PageContainer>
  );
}
