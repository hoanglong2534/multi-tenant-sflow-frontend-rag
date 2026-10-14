/**
 * Bảng lịch sử kỳ hợp đồng — dùng ở SCR-16 và nhúng ở SCR-15 tab Hợp đồng (02 SCR-15 mục c "nhúng lại bảng của SCR-16").
 * Mỗi kỳ là một dòng, không bao giờ ghi đè kỳ cũ (FR-04). Sắp cố định mới nhất trước, không phân trang (02 SCR-16 mục g).
 * Cột hoá đơn: kỳ chưa có hoá đơn có nút *Lập hoá đơn* mở SCR-17-M1 đã điền sẵn kỳ đó; đã có thì số hoá đơn mở SCR-18.
 */
import { Button, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { StatusTag } from '@/components/status/StatusTag';
import { SUBSCRIPTION_STATUS_TONE } from '@/components/status/statusTones';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDate } from '@/utils/format/dateTime';
import { formatVnd } from '@/utils/format/number';

import type { Subscription } from '../types/tenant';

import { CreateInvoiceModal } from './CreateInvoiceModal';

/** Bề rộng cột số thứ tự kỳ. */
const NO_COLUMN_WIDTH = 64;

/** Props của `SubscriptionTable`. */
interface SubscriptionTableProps {
  /** Tenant của các kỳ — để popup lập hoá đơn điền sẵn doanh nghiệp. */
  tenantId: number;
  /** Các kỳ, mới nhất trước. */
  subscriptions: Subscription[];
  /** Đang tải. */
  loading?: boolean;
}

/** Bảng các kỳ hợp đồng của một tenant. */
export function SubscriptionTable({ tenantId, subscriptions, loading }: SubscriptionTableProps) {
  const { t } = useTranslation('a_platform');
  const navigate = useAppNavigate();
  const language = currentLanguage();
  const [invoiceFor, setInvoiceFor] = useState<number | null>(null);

  const columns: ColumnsType<Subscription> = [
    { key: 'no', title: t('subscriptions.column.no'), dataIndex: 'no', width: NO_COLUMN_WIDTH },
    { key: 'package', title: t('subscriptions.column.package'), render: (_value, row) => row.package.packageName },
    { key: 'start', title: t('subscriptions.column.start'), render: (_value, row) => formatDate(row.startDate) },
    { key: 'end', title: t('subscriptions.column.end'), render: (_value, row) => formatDate(row.endDate) },
    {
      key: 'price',
      title: t('subscriptions.column.price'),
      align: 'right',
      render: (_value, row) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatVnd(row.price, language)}</span>,
    },
    {
      key: 'status',
      title: t('subscriptions.column.status'),
      render: (_value, row) => <StatusTag tone={SUBSCRIPTION_STATUS_TONE[row.status]}>{t(`subscriptionStatus.${row.status}`)}</StatusTag>,
    },
    {
      key: 'note',
      title: t('subscriptions.column.note'),
      render: (_value, row) => row.note ?? <Typography.Text type="secondary">—</Typography.Text>,
    },
    {
      key: 'invoice',
      title: t('subscriptions.column.invoice'),
      render: (_value, row) => {
        if (row.invoice) {
          return (
            <Button type="link" size="small" onClick={() => navigate(pathOf('SCR-18', { invoiceId: row.invoice?.id ?? 0 }))}>
              {row.invoice.invoiceNo}
            </Button>
          );
        }
        // Huỷ thì không lập hoá đơn nữa
        if (row.status === 'CANCELLED') return null;
        return (
          <Button type="link" size="small" onClick={() => setInvoiceFor(row.id)}>
            {t('subscriptions.createInvoice')}
          </Button>
        );
      },
    },
  ];

  return (
    <>
      <Table<Subscription>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={subscriptions}
        pagination={false}
        locale={{ emptyText: t('subscriptions.empty') }}
        scroll={{ x: 'max-content' }}
      />
      <CreateInvoiceModal
        open={invoiceFor !== null}
        tenantId={tenantId}
        subscriptionId={invoiceFor ?? undefined}
        onClose={() => setInvoiceFor(null)}
      />
    </>
  );
}
