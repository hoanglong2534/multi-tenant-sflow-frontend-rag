/**
 * Trang Báo cáo đơn theo đơn vị, lĩnh vực, trạng thái: chọn khoảng ngày gửi (mặc định tháng này, tối đa 24 tháng), đơn
 * vị, lĩnh vực, mẫu đơn, trạng thái; năm thẻ số (tổng, đã duyệt, đang chạy, từ chối, đã huỷ), hai biểu đồ thanh ngang —
 * bấm một thanh là thêm bộ lọc — và bảng theo mẫu đơn; bấm một dòng mở danh sách đơn cùng bộ lọc. Số liệu chỉ trong phạm vi
 * xem đơn của người xem (toàn doanh nghiệp, hoặc các đơn vị mình làm trưởng). Bộ lọc nằm trên địa chỉ trang.
 */
import { Button, Col, Flex, Row, Select, Table, theme, TreeSelect } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { HorizontalBarList } from '@/components/chart/HorizontalBarList';
import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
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
import { isValidReportRange, quickRange, widestRange, type ReportRange } from '@/components/report/reportRange';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useDirectoryDepartmentTree } from '@/lib/directory/orgDirectoryQueries';
import { currentLanguage } from '@/lib/i18n/i18n';
import { useSessionStore } from '@/lib/store/sessionStore';
import type { DirectoryDepartment } from '@/types/directory';
import { TICKET_STATUSES, type TicketStatus } from '@/types/enums';
import { formatNumber } from '@/utils/format/number';

import { tenantReportApi } from '../api/tenantReportApi';
import { useTicketReport } from '../api/reportQueries';
import { ReportBlock } from '../components/ReportBlock';
import type { TicketReport, TicketReportFormRow, TicketReportQuery } from '../types/tenantReport';
import { formatDuration, formatPercent } from '../utils/reportFormat';
import { ticketListLink } from '../utils/ticketListLink';

/** Khai báo bộ lọc của trang — tên trên địa chỉ trang. */
const FILTERS = { from: 'text', to: 'text', dept: 'list', cat: 'list', form: 'list', status: 'list' } as const;
/** Khoảng dài nhất, tháng. */
const MAX_MONTHS = 24;
const FORM_PAGE_SIZE = 20;
const FILTER_WIDTH = 200;
/** Trạng thái chọn được ở bộ lọc — đơn nháp không vào báo cáo. */
const REPORT_STATUSES = TICKET_STATUSES.filter((status) => status !== 'DRAFT');

/** Đổi danh sách chuỗi trên địa chỉ thành danh sách số, bỏ giá trị sai. */
function toIds(values: string[]): number[] {
  return values.map((value) => Number.parseInt(value, 10)).filter(Number.isInteger);
}

/** Lọc bỏ trạng thái lạ trên địa chỉ. */
function toStatuses(values: string[]): TicketStatus[] {
  return values.filter((value): value is TicketStatus => (REPORT_STATUSES as readonly string[]).includes(value));
}

/**
 * Lựa chọn của ô lọc mẫu đơn gom theo lĩnh vực (nhóm antd `Select`); mẫu đơn chưa phân loại xếp nhóm cuối.
 * @param uncategorized tên nhóm mẫu đơn chưa phân loại theo ngôn ngữ giao diện.
 */
function groupFormsByCategory(options: TicketReport['options'] | undefined, uncategorized: string) {
  if (!options) return [];
  const groups = options.categories.map((category) => ({
    label: category.name,
    title: category.name,
    options: options.forms.filter((form) => form.categoryId === category.id).map((form) => ({ value: form.formCode, label: form.formName })),
  }));
  const knownIds = new Set(options.categories.map((category) => category.id));
  const loose = options.forms.filter((form) => form.categoryId === null || !knownIds.has(form.categoryId));
  if (loose.length > 0) {
    groups.push({ label: uncategorized, title: uncategorized, options: loose.map((form) => ({ value: form.formCode, label: form.formName })) });
  }
  return groups.filter((group) => group.options.length > 0);
}

/** Thêm một giá trị vào bộ lọc nhiều giá trị nếu chưa có. */
function withValue(values: string[], value: string): string[] {
  return values.includes(value) ? values : [...values, value];
}

/** Cột của bảng theo mẫu đơn; bấm tên mẫu đơn mở danh sách đơn đã lọc. */
function useFormColumns(linkOf: (row: TicketReportFormRow) => string): ColumnsType<TicketReportFormRow> {
  const { t } = useTranslation('h_report');
  const language = currentLanguage();
  const numberCell = (value: number) => formatNumber(value, language);
  return [
    { key: 'form', title: t('tickets.col.form'), render: (_, row) => <TransitionLink to={linkOf(row)}>{row.formName}</TransitionLink> },
    { key: 'category', title: t('tickets.col.category'), render: (_, row) => row.categoryName ?? t('tickets.uncategorized') },
    { key: 'total', title: t('tickets.col.total'), align: 'right', sorter: (a, b) => a.total - b.total, defaultSortOrder: 'descend', render: (_, row) => numberCell(row.total) },
    { key: 'approved', title: t('tickets.col.approved'), align: 'right', sorter: (a, b) => a.approved - b.approved, render: (_, row) => numberCell(row.approved) },
    { key: 'running', title: t('tickets.col.running'), align: 'right', sorter: (a, b) => a.running - b.running, render: (_, row) => numberCell(row.running) },
    { key: 'rejected', title: t('tickets.col.rejected'), align: 'right', sorter: (a, b) => a.rejected - b.rejected, render: (_, row) => numberCell(row.rejected) },
    {
      key: 'rejectRate',
      title: t('tickets.col.rejectRate'),
      align: 'right',
      sorter: (a, b) => (a.rejectRate ?? -1) - (b.rejectRate ?? -1),
      render: (_, row) => formatPercent(row.rejectRate, language),
    },
    {
      key: 'avgHours',
      title: t('tickets.col.avgTime'),
      align: 'right',
      sorter: (a, b) => (a.avgHours ?? -1) - (b.avgHours ?? -1),
      render: (_, row) => formatDuration(row.avgHours, t),
    },
  ];
}

/** Props của `TicketReportView`. */
interface TicketReportViewProps {
  /** Số liệu báo cáo. */
  report: TicketReport;
  /** Địa chỉ danh sách đơn ứng với một dòng mẫu đơn. */
  linkOf: (row: TicketReportFormRow) => string;
  /** Bấm một thanh đơn vị — thêm đơn vị đó vào bộ lọc. */
  onDepartment: (id: number) => void;
  /** Bấm một thanh lĩnh vực — thêm lĩnh vực đó vào bộ lọc. */
  onCategory: (id: number) => void;
}

/** Thẻ số, hai biểu đồ, bảng theo mẫu đơn. */
function TicketReportView({ report, linkOf, onDepartment, onCategory }: TicketReportViewProps) {
  const { t } = useTranslation('h_report');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const columns = useFormColumns(linkOf);
  const { byStatus, total } = report;
  const share = (count: number) => formatPercent(total === 0 ? null : Math.round((count / total) * 1000) / 10, language);
  const groupItems = (rows: TicketReport['byDepartment']) => rows.map((row) => ({ key: row.id === null ? '' : String(row.id), label: row.name, value: row.count }));
  const selectGroup = (key: string, apply: (id: number) => void) => {
    // Nhóm "chưa xếp" không có khoá để lọc
    if (key) apply(Number(key));
  };

  return (
    <Flex vertical gap={token.marginMD}>
      <Row gutter={[token.margin, token.margin]} wrap={false}>
        <Col flex={1}>
          <StatCard testId="card-total" label={t('tickets.total')} value={<CountUp value={total} format={(current) => formatNumber(current, language)} />} />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-approved" label={t('tickets.approved')} value={<CountUp value={byStatus.APPROVED} format={(current) => formatNumber(current, language)} />} hint={share(byStatus.APPROVED)} tone="success" />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-running" label={t('tickets.running')} value={<CountUp value={byStatus.PENDING + byStatus.REVISION_REQUESTED} format={(current) => formatNumber(current, language)} />} tone="info" />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-rejected" label={t('tickets.rejected')} value={<CountUp value={byStatus.REJECTED} format={(current) => formatNumber(current, language)} />} hint={share(byStatus.REJECTED)} tone="error" />
        </Col>
        <Col flex={1}>
          <StatCard testId="card-cancelled" label={t('tickets.cancelled')} value={<CountUp value={byStatus.CANCELLED} format={(current) => formatNumber(current, language)} />} />
        </Col>
      </Row>
      <Row gutter={[token.margin, token.margin]}>
        <Col span={12}>
          <SectionCard title={t('tickets.byDepartment')}>
            <HorizontalBarList
              testId="by-department"
              ariaLabel={t('tickets.byDepartment')}
              items={groupItems(report.byDepartment)}
              formatValue={(value) => formatNumber(value, language)}
              onSelect={(key) => selectGroup(key, onDepartment)}
              otherLabel={t('chart.other')}
            />
          </SectionCard>
        </Col>
        <Col span={12}>
          <SectionCard title={t('tickets.byCategory')}>
            <HorizontalBarList
              testId="by-category"
              ariaLabel={t('tickets.byCategory')}
              items={groupItems(report.byCategory)}
              formatValue={(value) => formatNumber(value, language)}
              onSelect={(key) => selectGroup(key, onCategory)}
              otherLabel={t('chart.other')}
            />
          </SectionCard>
        </Col>
      </Row>
      <SectionCard title={t('tickets.byForm')}>
        <Table<TicketReportFormRow>
          rowKey="formCode"
          size="middle"
          columns={columns}
          dataSource={report.byForm}
          pagination={{ pageSize: FORM_PAGE_SIZE, hideOnSinglePage: true, showSizeChanger: false }}
          onRow={(row) => ({ onClick: () => navigate(linkOf(row)), style: { cursor: 'pointer' } })}
          data-testid="form-table"
        />
      </SectionCard>
    </Flex>
  );
}

/** Trang Báo cáo đơn theo đơn vị, lĩnh vực, trạng thái. */
export function TicketReportPage() {
  const { t } = useTranslation(['h_report', 'f_ticket']);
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
  const categoryIds = toIds(params.filters.cat);
  const statuses = toStatuses(params.filters.status);
  const query: TicketReportQuery = { ...range, departmentId: departmentIds, categoryId: categoryIds, formCode: params.filters.form, status: statuses };
  const report = useTicketReport(query, isValid);
  const data = report.data;
  const departments = useDirectoryDepartmentTree();

  const allDepartmentOptions = toDepartmentOptions(departments.data ?? []);
  const departmentOptions = canViewAll ? allDepartmentOptions : managedBranches(allDepartmentOptions, new Set(managed));
  const categoryOptions = (data?.options.categories ?? []).map((option) => ({ value: String(option.id), label: option.name }));
  const formOptions = (data?.options.forms ?? []).map((option) => ({ value: option.formCode, label: option.formName }));
  const groupedFormOptions = groupFormsByCategory(data?.options, t('tickets.uncategorized'));

  /** Danh sách đơn cùng bộ lọc hiện tại, cộng thêm mẫu đơn của dòng được bấm. */
  const linkOf = (row: TicketReportFormRow) =>
    ticketListLink(screenPath('SCR-53'), canViewAll, {
      from: range.from,
      to: range.to,
      departmentId: departmentIds,
      categoryId: categoryIds,
      status: statuses,
      formId: [row.formId],
    });

  const labelOf = (options: { value: string; label: string }[], value: string) => options.find((option) => option.value === value)?.label ?? value;
  const departmentName = (id: number) => findDepartmentName(departments.data ?? [], id);
  const chips: FilterChip[] = [
    ...departmentIds.map((id) => ({
      key: `dept-${id}`,
      label: t('filter.departmentChip', { value: departmentName(id) ?? `#${id}` }),
      onRemove: () => params.setFilters({ dept: params.filters.dept.filter((value) => value !== String(id)) }),
    })),
    ...params.filters.cat.map((id) => ({
      key: `cat-${id}`,
      label: t('filter.categoryChip', { value: labelOf(categoryOptions, id) }),
      onRemove: () => params.setFilters({ cat: params.filters.cat.filter((value) => value !== id) }),
    })),
    ...params.filters.form.map((code) => ({
      key: `form-${code}`,
      label: t('filter.formChip', { value: labelOf(formOptions, code) }),
      onRemove: () => params.setFilters({ form: params.filters.form.filter((value) => value !== code) }),
    })),
    ...statuses.map((status) => ({
      key: `status-${status}`,
      label: t('filter.statusChip', { value: t(`f_ticket:status.${status}`) }),
      onRemove: () => params.setFilters({ status: statuses.filter((value) => value !== status) }),
    })),
  ];
  const clearFilters = () => params.setFilters({ dept: [], cat: [], form: [], status: [] });
  const emptyText = data?.scope === 'DEPARTMENT' ? t('tickets.emptyDepartment') : t('tickets.empty');

  return (
    <PageContainer>
      <PageHeader
        title={t('common:screens.SCR-59')}
        description={t('tickets.description')}
        extra={canExport ? <ExportButton disabled={!isValid} onExport={() => tenantReportApi.exportTicketReport(query)} /> : null}
      />
      <Flex vertical gap={token.marginMD}>
        <SectionCard>
          <Flex vertical gap={token.marginSM}>
            <ReportRangePicker value={range} onChange={(next) => params.setFilters(next)} unit="day" maxMonths={MAX_MONTHS} ariaLabel={t('filter.range')} />
            <FilterBar chips={chips} onClearAll={clearFilters}>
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
              <Select<string[]>
                mode="multiple"
                optionFilterProp="label"
                aria-label={t('filter.category')}
                placeholder={t('filter.category')}
                value={params.filters.cat}
                options={categoryOptions}
                onChange={(values) => params.setFilters({ cat: values })}
                maxTagCount="responsive"
                style={{ minWidth: FILTER_WIDTH }}
              />
              <Select<string[]>
                mode="multiple"
                optionFilterProp="label"
                aria-label={t('filter.form')}
                placeholder={t('filter.form')}
                value={params.filters.form}
                options={groupedFormOptions}
                onChange={(values) => params.setFilters({ form: values })}
                maxTagCount="responsive"
                style={{ minWidth: FILTER_WIDTH }}
              />
              <Select<TicketStatus[]>
                mode="multiple"
                optionFilterProp="label"
                aria-label={t('filter.status')}
                placeholder={t('filter.status')}
                value={statuses}
                options={REPORT_STATUSES.map((status) => ({ value: status, label: t(`f_ticket:status.${status}`) }))}
                onChange={(values) => params.setFilters({ status: values })}
                maxTagCount="responsive"
                style={{ minWidth: FILTER_WIDTH }}
              />
            </FilterBar>
          </Flex>
        </SectionCard>
        {isValid ? (
          <ReportBlock isLoading={report.isLoading} isRefreshing={report.isPlaceholderData} error={data ? null : report.error} onRetry={() => void report.refetch()} testId="ticket-report">
            {data && data.total === 0 ? (
              <EmptyState
                description={<span data-testid="ticket-report-empty">{emptyText}</span>}
                action={<Button onClick={() => params.setFilters(widestRange('day', MAX_MONTHS))}>{t('filter.widenRange')}</Button>}
              />
            ) : null}
            {data && data.total > 0 ? (
              <TicketReportView
                report={data}
                linkOf={linkOf}
                onDepartment={(id) => params.setFilters({ dept: withValue(params.filters.dept, String(id)) })}
                onCategory={(id) => params.setFilters({ cat: withValue(params.filters.cat, String(id)) })}
              />
            ) : null}
          </ReportBlock>
        ) : null}
      </Flex>
    </PageContainer>
  );
}

/** Tên một đơn vị trong cây đơn vị; không thấy → `undefined`. */
function findDepartmentName(tree: DirectoryDepartment[], id: number): string | undefined {
  for (const node of tree) {
    if (node.id === id) return node.deptName;
    const found = findDepartmentName(node.children, id);
    if (found) return found;
  }
  return undefined;
}
