/**
 * SCR-66 · Hợp đồng và hoá đơn của doanh nghiệp · FR-04, FR-05, FR-06 · EP-03-50 → 52
 *
 * Tenant Admin xem kỳ hợp đồng và hoá đơn CỦA CHÍNH doanh nghiệp mình (02 SCR-66) — chỉ đọc, không tạo, sửa, huỷ gì. Dữ
 * liệu luôn lọc theo tenant của phiên: không có ô chọn doanh nghiệp. Điều kiện là vai trò hệ thống Quản trị doanh nghiệp,
 * không phải mã quyền (guard `tenantAdmin` ở screens.ts; máy chủ trả 403 MSG-30). Hai tab: *Hợp đồng* (không ghi chú nội
 * bộ) · *Hoá đơn (N chưa thanh toán)* — dòng mở rộng được, nút *Thanh toán* mở SCR-19 bằng liên kết có chữ ký, *Tải PDF*.
 */
import { Button, Descriptions, Flex, Select, Space, Table, Tabs, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';

import { FilterBar, type FilterChip } from '@/components/data-table/FilterBar';
import { ServerTable } from '@/components/data-table/ServerTable';
import { useTableParams } from '@/components/data-table/useTableParams';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { useNotify } from '@/components/feedback/useNotify';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { INVOICE_STATUS_TONE, SUBSCRIPTION_STATUS_TONE } from '@/components/status/statusTones';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { currentLanguage } from '@/lib/i18n/i18n';
import { useSessionStore } from '@/lib/store/sessionStore';
import { layoutSize } from '@/lib/theme/tokens';
import { INVOICE_STATUSES, type InvoiceStatus } from '@/types/enums';
import { daysUntil, formatDate, formatDateTime } from '@/utils/format/dateTime';
import { formatVnd } from '@/utils/format/number';

import { useBillingInvoices, useBillingOverview, useBillingSubscriptions, useOpenBillingInvoice } from '../api/billingQueries';
import { InvoicePdfButton } from '../components/InvoicePdfButton';
import type { InvoicePrintData } from '../components/InvoicePrintView';
import type { InvoiceBrief, TenantSubscription } from '../types/invoice';

/** Khai báo bộ lọc của màn — tab đang mở và trạng thái hoá đơn, giữ trên địa chỉ trang. */
const FILTERS = { tab: 'text', status: 'list' } as const;
/** Trạng thái hoá đơn còn mở trang thanh toán được (02 SCR-66 mục e); `PROCESSING` thì máy chủ quyết qua `paymentUrl`. */
const PAYABLE_STATUSES: readonly InvoiceStatus[] = ['PENDING', 'FAILED', 'PROCESSING'];

function isInvoiceStatus(value: string): value is InvoiceStatus {
  return (INVOICE_STATUSES as readonly string[]).includes(value);
}

/** Màn SCR-66: hợp đồng và hoá đơn của doanh nghiệp đang đăng nhập. */
export function TenantBillingPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const tenantName = useSessionStore((state) => state.branding?.displayName ?? '');
  const params = useTableParams(FILTERS);
  const tab = params.filters.tab === 'invoices' ? 'invoices' : 'subscriptions';
  const statuses = params.filters.status.filter(isInvoiceStatus);

  const overview = useBillingOverview();
  const subscriptions = useBillingSubscriptions();
  const invoices = useBillingInvoices({ page: params.page, size: params.size, status: statuses });
  const openInvoice = useOpenBillingInvoice();

  /** Lấy liên kết có chữ ký mới nhất rồi mở SCR-19; hoá đơn vừa đổi trạng thái ở nơi khác → MSG-34 (02 SCR-66 mục e). */
  const pay = (row: InvoiceBrief) =>
    openInvoice.mutate(row.invoiceNo, {
      onSuccess: (detail) => {
        if (!detail.paymentUrl) {
          notify.show({ code: 'MSG-34', params: { doiTuong: t('billing.invoiceWord'), ten: row.invoiceNo, trangThai: t(`invoiceStatus.${detail.status}`) } });
          return;
        }
        const url = new URL(detail.paymentUrl, window.location.origin);
        navigate(`${url.pathname}${url.search}`);
      },
    });

  const toPrint = (row: InvoiceBrief): InvoicePrintData => ({
    invoiceNo: row.invoiceNo,
    tenantName,
    packageName: row.period.packageName,
    periodStart: row.period.startDate,
    periodEnd: row.period.endDate,
    issueDate: row.issueDate,
    dueDate: row.dueDate,
    amount: row.amount,
    status: row.status,
    paidAt: row.paidAt,
  });

  const renderDue = (row: InvoiceBrief) => {
    const days = daysUntil(row.dueDate);
    const unpaid = row.status !== 'PAID' && row.status !== 'CANCELLED';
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

  const subscriptionColumns: ColumnsType<TenantSubscription> = [
    { key: 'no', title: t('subscriptions.column.no'), dataIndex: 'no' },
    { key: 'package', title: t('subscriptions.column.package'), dataIndex: 'packageName' },
    { key: 'start', title: t('subscriptions.column.start'), render: (_value, row) => formatDate(row.startDate) },
    { key: 'end', title: t('subscriptions.column.end'), render: (_value, row) => formatDate(row.endDate) },
    { key: 'price', title: t('subscriptions.column.price'), align: 'right', render: (_value, row) => formatVnd(row.price, language) },
    {
      key: 'status',
      title: t('subscriptions.column.status'),
      render: (_value, row) => <StatusTag tone={SUBSCRIPTION_STATUS_TONE[row.status]}>{t(`subscriptionStatus.${row.status}`)}</StatusTag>,
    },
  ];

  const invoiceColumns: ColumnsType<InvoiceBrief> = [
    { key: 'no', title: t('invoices.column.invoiceNo'), render: (_value, row) => <Typography.Text code>{row.invoiceNo}</Typography.Text> },
    {
      key: 'period',
      title: t('invoices.column.period'),
      render: (_value, row) => `${formatDate(row.period.startDate)} – ${formatDate(row.period.endDate)}`,
    },
    { key: 'amount', title: t('invoices.column.amount'), align: 'right', render: (_value, row) => formatVnd(row.amount, language) },
    { key: 'due', title: t('invoices.column.dueDate'), render: (_value, row) => renderDue(row) },
    {
      key: 'status',
      title: t('invoices.column.status'),
      render: (_value, row) => <StatusTag tone={INVOICE_STATUS_TONE[row.status]}>{t(`invoiceStatus.${row.status}`)}</StatusTag>,
    },
    {
      key: 'actions',
      title: t('invoices.column.actions'),
      fixed: 'right',
      render: (_value, row) => (
        <Space size="small">
          {PAYABLE_STATUSES.includes(row.status) ? (
            <Button
              type="primary"
              size="small"
              loading={openInvoice.isPending && openInvoice.variables === row.invoiceNo}
              onClick={() => pay(row)}
            >
              {t('billing.pay')}
            </Button>
          ) : null}
          <InvoicePdfButton data={toPrint(row)} size="small" />
        </Space>
      ),
    },
  ];

  const chips: FilterChip[] = statuses.map((status) => ({
    key: `status-${status}`,
    label: `${t('invoices.filter.status')}: ${t(`invoiceStatus.${status}`)}`,
    onRemove: () => params.setFilters({ status: statuses.filter((value) => value !== status) }),
  }));
  const unpaidCount = overview.data?.unpaidCount ?? 0;

  const invoicesTab = (
    <>
      <FilterBar chips={chips} onClearAll={() => params.setFilters({ status: [] })}>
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
      </FilterBar>
      <ServerTable<InvoiceBrief>
        rowKey="id"
        size="middle"
        columns={invoiceColumns}
        page={invoices.data}
        loading={invoices.isFetching}
        error={invoices.error}
        onRetry={() => void invoices.refetch()}
        onPageChange={params.setPage}
        emptyText={t('billing.invoicesEmpty')}
        isFiltered={statuses.length > 0}
        onClearFilters={() => params.setFilters({ status: [] })}
        scroll={{ x: 'max-content' }}
        expandable={{
          expandedRowRender: (row) => (
            <Descriptions
              size="small"
              column={{ xs: 1, md: 4 }}
              items={[
                { key: 'period', label: t('invoices.column.period'), children: `${formatDate(row.period.startDate)} – ${formatDate(row.period.endDate)}` },
                { key: 'issue', label: t('invoices.column.issueDate'), children: formatDate(row.issueDate) },
                { key: 'due', label: t('invoices.column.dueDate'), children: formatDate(row.dueDate) },
                { key: 'paid', label: t('billing.paidAt'), children: row.paidAt ? formatDateTime(row.paidAt) : '—' },
              ]}
            />
          ),
        }}
      />
      <Typography.Text type="secondary">{t('invoiceDetail.vatNote')}</Typography.Text>
    </>
  );

  return (
    <PageContainer>
      <PageHeader title={t('screens.SCR-66')} description={t('billing.description')} />
      <QueryStateView isLoading={overview.isLoading} error={overview.error} onRetry={() => void overview.refetch()}>
        <SectionCard>
          <Descriptions
            column={{ xs: 1, md: 2 }}
            items={[
              { key: 'package', label: t('billing.currentPackage'), children: <Typography.Text strong>{overview.data?.packageName}</Typography.Text> },
              { key: 'expire', label: t('billing.expireDate'), children: overview.data ? formatDate(overview.data.expireDate) : '—' },
            ]}
          />
          <Tabs
            activeKey={tab}
            onChange={(key) => params.setFilters({ tab: key === 'invoices' ? 'invoices' : undefined })}
            items={[
              {
                key: 'subscriptions',
                label: t('billing.tabSubscriptions'),
                children: (
                  <Table<TenantSubscription>
                    rowKey="id"
                    size="middle"
                    columns={subscriptionColumns}
                    dataSource={subscriptions.data ?? []}
                    loading={subscriptions.isFetching}
                    pagination={false}
                    locale={{ emptyText: t('subscriptions.empty') }}
                    scroll={{ x: 'max-content' }}
                  />
                ),
              },
              {
                key: 'invoices',
                label: unpaidCount > 0 ? t('billing.tabInvoicesUnpaid', { n: unpaidCount }) : t('billing.tabInvoices'),
                children: invoicesTab,
              },
            ]}
          />
        </SectionCard>
      </QueryStateView>
    </PageContainer>
  );
}
