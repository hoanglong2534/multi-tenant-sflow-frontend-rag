/**
 * SCR-17 · Danh sách hoá đơn · FR-05, FR-65 · EP-03-24 → 31
 *
 * Theo dõi công nợ của nền tảng (02 SCR-17): 4 thẻ tổng hợp *Đã thu trong kỳ · Chưa thu · Quá hạn · Thất bại* (bấm thẻ để
 * lọc), bảng hoá đơn — số hoá đơn mở SCR-18, doanh nghiệp mở SCR-15, hạn thanh toán kèm *Quá hạn N ngày*. Lọc theo trạng
 * thái (chọn nhiều), doanh nghiệp, khoảng ngày lập ≤ 24 tháng (mặc định tháng hiện tại), *chỉ quá hạn*, tìm theo số hoá đơn
 * và tên doanh nghiệp. Mặc định hoá đơn quá hạn lên đầu. Hành động mỗi dòng khi chưa thu: gửi lại thư, đánh dấu đã thu,
 * huỷ. *Lập hoá đơn* mở SCR-17-M1.
 */
import { CheckCircleOutlined, MailOutlined, PlusOutlined, StopOutlined } from '@ant-design/icons';
import { Button, Checkbox, Col, DatePicker, Flex, Row, Select, Space, theme, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ExportButton } from '@/components/data-table/ExportButton';
import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { SearchInput } from '@/components/data-table/SearchInput';
import { ServerTable } from '@/components/data-table/ServerTable';
import { StatCard } from '@/components/data-table/StatCard';
import { useTableParams } from '@/components/data-table/useTableParams';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { INVOICE_STATUS_TONE } from '@/components/status/statusTones';
import { pathOf } from '@/config/screens';
import { currentLanguage } from '@/lib/i18n/i18n';
import { layoutSize } from '@/lib/theme/tokens';
import { INVOICE_STATUSES, type InvoiceStatus } from '@/types/enums';
import { daysUntil, formatDate, formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';

import { invoiceApi } from '../api/invoiceApi';
import { useInvoices, useResendInvoiceMail } from '../api/billingQueries';
import { CreateInvoiceModal } from '../components/CreateInvoiceModal';
import { InvoiceActionModal, type InvoiceAction, type InvoiceActionTarget } from '../components/InvoiceActionModal';
import { TenantSelect } from '../components/TenantSelect';
import type { InvoiceListItem, InvoiceListQuery } from '../types/invoice';

/** Bề rộng cột doanh nghiệp — tên dài xuống dòng thay vì đẩy bảng rộng ra (bảng 9 cột phải vừa khổ 1280 px, NFR-31). */
const TENANT_COLUMN_WIDTH = 180;
/** Khoảng ngày lập tối đa của bộ lọc, tháng (02 SCR-17 mục d). */
const MAX_RANGE_MONTHS = 24;
const DATE_FORMAT = 'DD/MM/YYYY';
const API_DATE = 'YYYY-MM-DD';
/** Khai báo bộ lọc của màn — tên trên địa chỉ trang. */
const FILTERS = { q: 'text', status: 'list', tenant: 'text', from: 'text', to: 'text', overdue: 'text' } as const;
/** Trạng thái được tính là "chưa thu" — thẻ *Chưa thu* lọc theo nhóm này. */
const UNPAID_STATUSES: InvoiceStatus[] = ['PENDING', 'PROCESSING', 'FAILED'];
/** Trạng thái còn gửi lại thư, huỷ, đánh dấu đã thu được ngay trên dòng. */
const OPEN_STATUSES: readonly InvoiceStatus[] = ['PENDING', 'FAILED'];

function isInvoiceStatus(value: string): value is InvoiceStatus {
  return (INVOICE_STATUSES as readonly string[]).includes(value);
}

/** Hai mảng trạng thái giống hệt nhau, không kể thứ tự. */
function sameStatuses(a: readonly InvoiceStatus[], b: readonly InvoiceStatus[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

/** Màn SCR-17: danh sách hoá đơn của nền tảng. */
export function InvoiceListPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const notify = useNotify();
  const language = currentLanguage();

  // Mặc định tháng hiện tại (02 SCR-17 mục d) — đối tượng ổn định để useTableParams không tính lại mỗi lần vẽ
  const defaults = useMemo(
    () => ({ from: dayjs().startOf('month').format(API_DATE), to: dayjs().endOf('month').format(API_DATE) }),
    [],
  );
  const params = useTableParams(FILTERS, { defaults });
  const statuses = params.filters.status.filter(isInvoiceStatus);
  const tenantId = params.filters.tenant ? Number(params.filters.tenant) : undefined;
  const overdueOnly = params.filters.overdue === '1';
  const filter: InvoiceListQuery = {
    q: params.filters.q,
    status: statuses,
    tenantId,
    issueFrom: params.filters.from,
    issueTo: params.filters.to,
    overdueOnly,
  };
  const invoices = useInvoices({ ...filter, page: params.page, size: params.size });
  const resendMail = useResendInvoiceMail();

  const [createOpen, setCreateOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<{ invoice: InvoiceActionTarget; action: InvoiceAction } | null>(null);

  const money = (value: number) => `${formatNumber(value, language)} ₫`;
  const summary = invoices.data?.summary;
  const rangeValue: [Dayjs, Dayjs] | null = params.filters.from && params.filters.to ? [dayjs(params.filters.from), dayjs(params.filters.to)] : null;

  /** Chặn khoảng ngày quá 24 tháng ngay trên lịch: chọn xong ngày đầu thì ngày cuối chỉ được trong 24 tháng. */
  const [rangeStart, setRangeStart] = useState<Dayjs | null>(null);
  const isDateDisabled = (day: Dayjs) => {
    if (!rangeStart) return false;
    return day.isAfter(rangeStart.add(MAX_RANGE_MONTHS, 'month')) || day.isBefore(rangeStart.subtract(MAX_RANGE_MONTHS, 'month'));
  };

  const resend = (row: InvoiceListItem) =>
    resendMail.mutate(row.id, { onSuccess: (result) => notify.show({ code: 'MSG-04', params: { diaChiThu: result.mailTo } }) });

  /** Thẻ tổng hợp lọc theo nhóm trạng thái; bấm lại thẻ đang chọn thì bỏ lọc. */
  const toggleStatusCard = (group: InvoiceStatus[]) =>
    params.setFilters({ status: sameStatuses(statuses, group) ? [] : group, overdue: undefined });

  const renderDue = (row: InvoiceListItem) => {
    const unpaid = UNPAID_STATUSES.includes(row.status);
    const days = daysUntil(row.dueDate);
    if (!unpaid || days >= 0) return formatDate(row.dueDate);
    return (
      <Flex vertical>
        <span>{formatDate(row.dueDate)}</span>
        <Typography.Text type="danger" style={{ fontSize: token.fontSizeSM }}>
          {t('invoices.overdueDays', { n: -days })}
        </Typography.Text>
      </Flex>
    );
  };

  const renderActions = (row: InvoiceListItem) => {
    if (!OPEN_STATUSES.includes(row.status)) return null;
    const target: InvoiceActionTarget = { id: row.id, invoiceNo: row.invoiceNo, amount: row.amount };
    return (
      <Space size={0}>
        <Tooltip title={t('invoices.resendMail')}>
          <Button
            type="text"
            icon={<MailOutlined />}
            aria-label={t('invoices.resendMailAria', { soHoaDon: row.invoiceNo })}
            loading={resendMail.isPending && resendMail.variables === row.id}
            onClick={() => resend(row)}
          />
        </Tooltip>
        <Tooltip title={t('invoices.markPaid')}>
          <Button
            type="text"
            icon={<CheckCircleOutlined />}
            aria-label={t('invoices.markPaidAria', { soHoaDon: row.invoiceNo })}
            onClick={() => setActionTarget({ invoice: target, action: 'MARK_PAID' })}
          />
        </Tooltip>
        <Tooltip title={t('invoices.cancel')}>
          <Button
            type="text"
            danger
            icon={<StopOutlined />}
            aria-label={t('invoices.cancelAria', { soHoaDon: row.invoiceNo })}
            onClick={() => setActionTarget({ invoice: target, action: 'CANCEL' })}
          />
        </Tooltip>
      </Space>
    );
  };

  const columns: ColumnsType<InvoiceListItem> = [
    {
      key: 'invoiceNo',
      title: t('invoices.column.invoiceNo'),
      render: (_value, row) => (
        <TransitionLink to={pathOf('SCR-18', { invoiceId: row.id })} style={{ fontFamily: token.fontFamilyCode }}>
          {row.invoiceNo}
        </TransitionLink>
      ),
    },
    {
      key: 'tenant',
      title: t('invoices.column.tenant'),
      width: TENANT_COLUMN_WIDTH,
      render: (_value, row) => <TransitionLink to={pathOf('SCR-15', { tenantId: row.tenant.id })}>{row.tenant.tenantName}</TransitionLink>,
    },
    {
      key: 'period',
      title: t('invoices.column.period'),
      render: (_value, row) => (
        <Flex vertical>
          <span>{formatDate(row.period.startDate)} –</span>
          <span>{formatDate(row.period.endDate)}</span>
        </Flex>
      ),
    },
    {
      key: 'amount',
      title: t('invoices.column.amount'),
      align: 'right',
      render: (_value, row) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(row.amount)}</span>,
    },
    { key: 'issueDate', title: t('invoices.column.issueDate'), render: (_value, row) => formatDate(row.issueDate) },
    { key: 'dueDate', title: t('invoices.column.dueDate'), render: (_value, row) => renderDue(row) },
    {
      key: 'status',
      title: t('invoices.column.status'),
      // Mốc thanh toán chỉ có khi đã thu (02 SCR-17 mục d) — hiện thành dòng phụ dưới nhãn, đỡ một cột cho bảng vừa khổ
      render: (_value, row) => (
        <Flex vertical align="flex-start" gap={token.marginXXS}>
          <StatusTag tone={INVOICE_STATUS_TONE[row.status]}>{t(`invoiceStatus.${row.status}`)}</StatusTag>
          {row.paidAt ? (
            <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
              {formatDateTime(row.paidAt)}
            </Typography.Text>
          ) : null}
        </Flex>
      ),
    },
    { key: 'actions', title: t('invoices.column.actions'), fixed: 'right', render: (_value, row) => renderActions(row) },
  ];

  const chips: FilterChip[] = statuses.map((status) => ({
    key: `status-${status}`,
    label: `${t('invoices.filter.status')}: ${t(`invoiceStatus.${status}`)}`,
    onRemove: () => params.setFilters({ status: statuses.filter((value) => value !== status) }),
  }));
  if (tenantId !== undefined) {
    chips.push({ key: 'tenant', label: t('invoices.filter.tenantChip'), onRemove: () => params.setFilters({ tenant: undefined }) });
  }
  if (overdueOnly) {
    chips.push({ key: 'overdue', label: t('invoices.filter.overdueOnly'), onRemove: () => params.setFilters({ overdue: undefined }) });
  }
  if (params.filters.q) {
    chips.push({ key: 'q', label: `"${params.filters.q}"`, onRemove: () => params.setFilters({ q: undefined }) });
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('screens.SCR-17')}
        description={t('invoices.description')}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
            {t('invoices.create')}
          </Button>
        }
      />
      <Flex vertical gap={token.marginLG}>
        <Row gutter={[token.margin, token.margin]}>
          <Col xs={12} lg={6}>
            <StatCard
              label={t('invoices.card.paid')}
              value={summary ? money(summary.paidAmount) : '—'}
              tone="success"
              active={sameStatuses(statuses, ['PAID'])}
              onClick={() => toggleStatusCard(['PAID'])}
            />
          </Col>
          <Col xs={12} lg={6}>
            <StatCard
              label={t('invoices.card.unpaid')}
              value={summary ? money(summary.unpaidAmount) : '—'}
              tone="warning"
              active={sameStatuses(statuses, UNPAID_STATUSES)}
              onClick={() => toggleStatusCard(UNPAID_STATUSES)}
            />
          </Col>
          <Col xs={12} lg={6}>
            <StatCard
              label={t('invoices.card.overdue')}
              value={summary?.overdueCount ?? '—'}
              hint={t('invoices.card.invoiceUnit')}
              tone="error"
              active={overdueOnly}
              onClick={() => params.setFilters({ overdue: overdueOnly ? undefined : '1', status: [] })}
            />
          </Col>
          <Col xs={12} lg={6}>
            <StatCard
              label={t('invoices.card.failed')}
              value={summary?.failedCount ?? '—'}
              hint={t('invoices.card.invoiceUnit')}
              tone="error"
              active={sameStatuses(statuses, ['FAILED'])}
              onClick={() => toggleStatusCard(['FAILED'])}
            />
          </Col>
        </Row>

        <SectionCard>
          <FilterBar chips={chips} onClearAll={params.clearFilters} extra={<ExportButton onExport={() => invoiceApi.exportInvoices(filter)} />}>
            <SearchInput
              value={params.filters.q ?? ''}
              onSearch={(q) => params.setFilters({ q: q || undefined })}
              placeholder={t('invoices.searchPlaceholder')}
              ariaLabel={t('invoices.searchPlaceholder')}
            />
            <Select<InvoiceStatus[]>
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              aria-label={t('invoices.filter.status')}
              placeholder={t('invoices.filter.status')}
              value={statuses}
              onChange={(value) => params.setFilters({ status: value })}
              options={INVOICE_STATUSES.map((status) => ({ value: status, label: t(`invoiceStatus.${status}`) }))}
              style={{ minWidth: layoutSize.filterSelectWidth }}
            />
            <TenantSelect
              value={tenantId}
              allowClear
              onChange={(value) => params.setFilters({ tenant: value === undefined ? undefined : String(value) })}
              placeholder={t('invoices.filter.tenant')}
              ariaLabel={t('invoices.filter.tenant')}
            />
            <DatePicker.RangePicker
              aria-label={t('invoices.filter.range')}
              format={DATE_FORMAT}
              allowClear={false}
              value={rangeValue}
              disabledDate={isDateDisabled}
              onCalendarChange={(value) => setRangeStart(value?.[0] ?? null)}
              onOpenChange={(open) => !open && setRangeStart(null)}
              onChange={(value) => {
                const [start, end] = value ?? [];
                if (start && end) params.setFilters({ from: start.format(API_DATE), to: end.format(API_DATE) });
              }}
            />
            <Checkbox checked={overdueOnly} onChange={(event) => params.setFilters({ overdue: event.target.checked ? '1' : undefined })}>
              {t('invoices.filter.overdueOnly')}
            </Checkbox>
          </FilterBar>
          <ServerTable<InvoiceListItem>
            rowKey="id"
            size="middle"
            columns={columns}
            page={invoices.data}
            loading={invoices.isFetching}
            error={invoices.error}
            onRetry={() => void invoices.refetch()}
            onPageChange={params.setPage}
            emptyText={t('invoices.empty')}
            isFiltered={params.isFiltered}
            onClearFilters={params.clearFilters}
            scroll={{ x: 'max-content' }}
          />
        </SectionCard>
      </Flex>

      <CreateInvoiceModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <InvoiceActionModal target={actionTarget?.invoice ?? null} action={actionTarget?.action ?? 'CANCEL'} onClose={() => setActionTarget(null)} />
    </PageContainer>
  );
}
