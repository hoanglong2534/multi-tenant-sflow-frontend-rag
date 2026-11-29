/**
 * Trang Chi tiết hoá đơn và giao dịch — để đối soát một hoá đơn: thông tin hoá đơn, bảng MỌI lần thử thanh toán (mở rộng
 * dòng xem nguyên văn phản hồi của cổng), và các thao tác gửi lại thư, sao chép liên kết, đánh dấu đã thu, huỷ.
 * Giao dịch nghi vấn được giữ nguyên làm bằng chứng — có khối cảnh báo đầu trang, không có nút sửa giao dịch.
 */
import { CheckCircleOutlined, CopyOutlined, MailOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, App, Button, Descriptions, Flex, Space, Table, theme, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { QueryStateView } from '@/components/feedback/QueryStateView';
import { useNotify } from '@/components/feedback/useNotify';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { StatusTag } from '@/components/status/StatusTag';
import { PAYMENT_STATUS_TONE } from '@/components/status/statusTones';
import { pathOf } from '@/config/screens';
import { currentLanguage } from '@/lib/i18n/i18n';
import type { InvoiceStatus } from '@/types/enums';
import { formatDate, formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';
import { parseId } from '@/utils/route/parseId';

import { useCopyPaymentLink, useInvoice, useResendInvoiceMail } from '../api/billingQueries';
import { InvoiceActionModal, type InvoiceAction } from '../components/InvoiceActionModal';
import { InvoiceStatusTag } from '../components/InvoiceStatusTag';
import type { InvoiceDetail, PaymentTransaction } from '../types/invoice';
import { isPaymentRetryable } from '../utils/invoiceRetry';

/** Trạng thái còn gửi thư, sao chép liên kết, huỷ được (huỷ được thêm hoá đơn đang xử lý đã quá thời hạn giao dịch). */
const OPEN_STATUSES: readonly InvoiceStatus[] = ['PENDING', 'FAILED'];
/** Trạng thái đánh dấu đã thu được — gồm cả đang xử lý, phòng khi cổng không gọi ngược báo kết quả. */
const MARKABLE_STATUSES: readonly InvoiceStatus[] = ['PENDING', 'PROCESSING', 'FAILED'];

/** Các nút thao tác trên đầu trang, hiện theo trạng thái hoá đơn. */
function InvoiceActions({ invoice, onAction }: { invoice: InvoiceDetail; onAction: (action: InvoiceAction) => void }) {
  const { t } = useTranslation('a_platform');
  const { modal } = App.useApp();
  const notify = useNotify();
  const resendMail = useResendInvoiceMail();
  const copyLink = useCopyPaymentLink();
  const isOpen = OPEN_STATUSES.includes(invoice.status);
  // Đang xử lý mà đã qua mốc được thanh toán lại (khách bỏ dở ở cổng) thì huỷ được như hoá đơn còn mở
  const cancellable = isOpen || isPaymentRetryable(invoice);

  const copy = () =>
    copyLink.mutate(invoice.id, {
      onSuccess: async ({ url }) => {
        try {
          await navigator.clipboard.writeText(url);
          notify.show({ code: 'MSG-06' });
        } catch {
          // Trình duyệt không cho ghi bộ nhớ tạm (trang không ở ngữ cảnh an toàn, người dùng chặn)
          // → hiện liên kết để tự chép
          modal.info({ title: t('invoiceDetail.copyFallback'), content: <Typography.Text copyable>{url}</Typography.Text> });
        }
      },
    });

  return (
    <Space wrap>
      {isOpen ? (
        <Button
          icon={<MailOutlined />}
          loading={resendMail.isPending}
          onClick={() => resendMail.mutate(invoice.id, { onSuccess: (result) => notify.show({ code: 'MSG-04', params: { diaChiThu: result.mailTo } }) })}
        >
          {t('invoices.resendMail')}
        </Button>
      ) : null}
      {isOpen ? (
        <Button icon={<CopyOutlined />} loading={copyLink.isPending} onClick={copy}>
          {t('invoiceDetail.copyLink')}
        </Button>
      ) : null}
      {MARKABLE_STATUSES.includes(invoice.status) ? (
        <Button icon={<CheckCircleOutlined />} onClick={() => onAction('MARK_PAID')}>
          {t('invoices.markPaid')}
        </Button>
      ) : null}
      {cancellable ? (
        <Button danger icon={<StopOutlined />} onClick={() => onAction('CANCEL')}>
          {t('invoices.cancel')}
        </Button>
      ) : null}
    </Space>
  );
}

/** Trang chi tiết một hoá đơn và các lần thử thanh toán. */
export function InvoiceDetailPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const invoiceId = parseId(useParams<{ invoiceId: string }>().invoiceId);
  const invoice = useInvoice(invoiceId);
  const [action, setAction] = useState<InvoiceAction | null>(null);
  const data = invoice.data;
  const money = (value: number) => `${formatNumber(value, currentLanguage())} ₫`;

  const suspicious = (data?.transactions ?? []).filter((txn) => txn.status === 'SUSPICIOUS');
  // Giao dịch còn treo hoặc nghi vấn — máy chủ hỏi lại cổng về giao dịch này khi đánh dấu đã thu
  const openTxn = data?.transactions.find((txn) => txn.status === 'SUSPICIOUS' || txn.status === 'INITIATED');

  const columns: ColumnsType<PaymentTransaction> = [
    { key: 'txnRef', title: t('invoiceDetail.txn.txnRef'), render: (_value, row) => <Typography.Text code>{row.txnRef}</Typography.Text> },
    {
      key: 'gatewayTxnNo',
      title: t('invoiceDetail.txn.gatewayTxnNo'),
      render: (_value, row) => (row.gatewayTxnNo ? <Typography.Text code>{row.gatewayTxnNo}</Typography.Text> : '—'),
    },
    { key: 'amount', title: t('invoiceDetail.txn.amount'), align: 'right', render: (_value, row) => money(row.amount) },
    { key: 'bank', title: t('invoiceDetail.txn.bank'), render: (_value, row) => row.bankCode ?? '—' },
    { key: 'responseCode', title: t('invoiceDetail.txn.responseCode'), render: (_value, row) => row.responseCode ?? '—' },
    {
      key: 'status',
      title: t('invoiceDetail.txn.status'),
      render: (_value, row) => <StatusTag tone={PAYMENT_STATUS_TONE[row.status]}>{t(`paymentStatus.${row.status}`)}</StatusTag>,
    },
    { key: 'payDate', title: t('invoiceDetail.txn.payDate'), render: (_value, row) => (row.payDate ? formatDateTime(row.payDate) : '—') },
    { key: 'createdAt', title: t('invoiceDetail.txn.createdAt'), render: (_value, row) => formatDateTime(row.createdAt) },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={data?.invoiceNo ?? t('common:screens.SCR-18')}
        breadcrumb={[{ title: t('common:screens.SCR-17') }, { title: data?.invoiceNo ?? '' }]}
        extra={data ? <InvoiceActions invoice={data} onAction={setAction} /> : null}
      />
      <QueryStateView isLoading={invoice.isLoading} error={invoice.error} notFound={invoiceId === null} onRetry={() => void invoice.refetch()}>
        {data ? (
          <Flex vertical gap={token.marginLG}>
            {suspicious.length > 0 ? (
              <Alert
                type="error"
                showIcon
                message={t('invoiceDetail.suspiciousTitle', { n: suspicious.length })}
                description={t('invoiceDetail.suspiciousHint')}
              />
            ) : null}
            <SectionCard title={t('invoiceDetail.infoTitle')}>
              <Descriptions
                column={{ xs: 1, md: 2 }}
                items={[
                  { key: 'no', label: t('invoices.column.invoiceNo'), children: <Typography.Text strong>{data.invoiceNo}</Typography.Text> },
                  {
                    key: 'status',
                    label: t('invoices.column.status'),
                    children: <InvoiceStatusTag invoice={data} />,
                  },
                  {
                    key: 'tenant',
                    label: t('invoices.column.tenant'),
                    children: <TransitionLink to={pathOf('SCR-15', { tenantId: data.tenant.id })}>{data.tenant.tenantName}</TransitionLink>,
                  },
                  { key: 'tax', label: t('invoiceDetail.taxCode'), children: data.taxCode ?? '—' },
                  {
                    key: 'period',
                    label: t('invoices.column.period'),
                    children: `${formatDate(data.period.startDate)} – ${formatDate(data.period.endDate)}`,
                  },
                  { key: 'package', label: t('invoiceDetail.package'), children: data.period.packageName },
                  {
                    key: 'amount',
                    label: t('invoices.column.amount'),
                    children: (
                      <Flex vertical>
                        <Typography.Text strong style={{ fontSize: token.fontSizeHeading4 }}>
                          {money(data.amount)}
                        </Typography.Text>
                        <Typography.Text type="secondary">{t('invoiceDetail.vatNote')}</Typography.Text>
                      </Flex>
                    ),
                  },
                  { key: 'issue', label: t('invoices.column.issueDate'), children: formatDate(data.issueDate) },
                  { key: 'due', label: t('invoices.column.dueDate'), children: formatDate(data.dueDate) },
                  ...(data.paidAt ? [{ key: 'paid', label: t('invoices.column.paidAt'), children: formatDateTime(data.paidAt) }] : []),
                ]}
              />
            </SectionCard>
            <SectionCard title={t('invoiceDetail.txnTitle')}>
              <Table<PaymentTransaction>
                rowKey="txnRef"
                size="middle"
                columns={columns}
                dataSource={data.transactions}
                pagination={false}
                scroll={{ x: 'max-content' }}
                locale={{ emptyText: t('invoiceDetail.txnEmpty') }}
                expandable={{
                  rowExpandable: (row) => row.rawResponse !== null,
                  expandedRowRender: (row) => (
                    <Flex vertical gap={token.marginXXS}>
                      <Typography.Text type="secondary">{t('invoiceDetail.rawResponse')}</Typography.Text>
                      <Typography.Text code style={{ wordBreak: 'break-all' }}>
                        {row.rawResponse}
                      </Typography.Text>
                    </Flex>
                  ),
                }}
              />
            </SectionCard>
          </Flex>
        ) : null}
      </QueryStateView>
      <InvoiceActionModal
        target={action && data ? { id: data.id, invoiceNo: data.invoiceNo, amount: data.amount, txnRef: openTxn?.txnRef ?? null } : null}
        action={action ?? 'CANCEL'}
        onClose={() => setAction(null)}
      />
    </PageContainer>
  );
}
