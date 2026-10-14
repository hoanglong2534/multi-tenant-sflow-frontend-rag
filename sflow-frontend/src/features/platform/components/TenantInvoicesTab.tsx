/**
 * Tab *Hoá đơn* của SCR-15 (02 SCR-15 mục c): 5 hoá đơn gần nhất của doanh nghiệp (EP-03-11), số hoá đơn mở SCR-18.
 * Nút *Lập hoá đơn* mở SCR-17-M1 đã điền sẵn doanh nghiệp; *Xem tất cả* mở SCR-17 lọc theo doanh nghiệp này.
 */
import { Button, Flex, Table, theme } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { StatusTag } from '@/components/status/StatusTag';
import { INVOICE_STATUS_TONE } from '@/components/status/statusTones';
import { pathOf } from '@/config/screens';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDate } from '@/utils/format/dateTime';
import { formatVnd } from '@/utils/format/number';

import type { InvoiceBrief } from '../types/invoice';

import { CreateInvoiceModal } from './CreateInvoiceModal';

/** Props của `TenantInvoicesTab`. */
interface TenantInvoicesTabProps {
  /** Khoá tenant. */
  tenantId: number;
  /** 5 hoá đơn gần nhất, mới nhất trước. */
  invoices: InvoiceBrief[];
}

/** Bảng hoá đơn gần nhất của một doanh nghiệp. */
export function TenantInvoicesTab({ tenantId, invoices }: TenantInvoicesTabProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const language = currentLanguage();
  const [createOpen, setCreateOpen] = useState(false);

  const columns: ColumnsType<InvoiceBrief> = [
    {
      key: 'no',
      title: t('invoices.column.invoiceNo'),
      render: (_value, row) => <TransitionLink to={pathOf('SCR-18', { invoiceId: row.id })}>{row.invoiceNo}</TransitionLink>,
    },
    {
      key: 'period',
      title: t('invoices.column.period'),
      render: (_value, row) => `${formatDate(row.period.startDate)} – ${formatDate(row.period.endDate)}`,
    },
    { key: 'amount', title: t('invoices.column.amount'), align: 'right', render: (_value, row) => formatVnd(row.amount, language) },
    { key: 'issue', title: t('invoices.column.issueDate'), render: (_value, row) => formatDate(row.issueDate) },
    { key: 'due', title: t('invoices.column.dueDate'), render: (_value, row) => formatDate(row.dueDate) },
    {
      key: 'status',
      title: t('invoices.column.status'),
      render: (_value, row) => <StatusTag tone={INVOICE_STATUS_TONE[row.status]}>{t(`invoiceStatus.${row.status}`)}</StatusTag>,
    },
  ];

  return (
    <Flex vertical gap={token.margin}>
      <Flex justify="flex-end" gap={token.marginXS}>
        <TransitionLink to={`${pathOf('SCR-17')}?tenant=${tenantId}`}>{t('detail.allInvoices')}</TransitionLink>
        <Button onClick={() => setCreateOpen(true)}>{t('subscriptions.createInvoice')}</Button>
      </Flex>
      <Table<InvoiceBrief>
        rowKey="id"
        size="middle"
        columns={columns}
        dataSource={invoices}
        pagination={false}
        locale={{ emptyText: t('detail.invoicesEmpty') }}
        scroll={{ x: 'max-content' }}
      />
      <CreateInvoiceModal open={createOpen} tenantId={tenantId} onClose={() => setCreateOpen(false)} />
    </Flex>
  );
}
