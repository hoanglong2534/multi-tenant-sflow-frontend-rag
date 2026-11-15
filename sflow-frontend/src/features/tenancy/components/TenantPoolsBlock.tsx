/**
 * Khối ① (khu nền tảng) của trang Kiểm chứng cô lập — các bể kết nối tới CSDL doanh nghiệp đang mở: mỗi bể một doanh
 * nghiệp, kèm trạng thái doanh nghiệp, tên và dung lượng CSDL. Trình diễn: mở khối này trước và sau khi doanh nghiệp thứ
 * hai đăng nhập — một bể mới xuất hiện. CSDL không còn doanh nghiệp nào trỏ tới hiện nhãn đỏ để dọn.
 */
import { Alert, Button, Flex, Table, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { StatusTag } from '@/components/status/StatusTag';
import { TENANT_STATUS_TONE } from '@/components/status/statusTones';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatBytes } from '@/utils/format/number';

import { useTenantPools } from '../api/isolationQueries';
import type { TenantPool } from '../types/isolation';

import { IsolationBlock } from './IsolationBlock';

/** Ô trạng thái: trạng thái doanh nghiệp theo bảng màu chung; CSDL mồ côi tô đỏ. */
function PoolStatus({ status }: { status: TenantPool['status'] }) {
  const { t } = useTranslation(['common']);
  const tone = status === 'ORPHAN' ? 'error' : TENANT_STATUS_TONE[status];
  return <StatusTag tone={tone}>{t(`isolation.pools.statusValue.${status}`)}</StatusTag>;
}

/** Khối ① của cây quản trị nền tảng. */
export function TenantPoolsBlock() {
  const { t } = useTranslation(['common']);
  const pools = useTenantPools(true);
  const language = currentLanguage();

  return (
    <IsolationBlock marker="①" title={t('isolation.pools.title')} claim={t('isolation.pools.claim')}>
      <Flex justify="flex-end">
        <Button loading={pools.isFetching} onClick={() => void pools.refetch()}>
          {t('isolation.pools.refresh')}
        </Button>
      </Flex>
      {pools.error ? (
        <Alert type="error" showIcon message={<MessageText code="MSG-50" />} />
      ) : (
        <Table<TenantPool>
          rowKey="tenantCode"
          size="small"
          pagination={false}
          scroll={{ x: 'max-content' }}
          loading={pools.isLoading}
          dataSource={pools.data ?? []}
          locale={{ emptyText: t('isolation.pools.empty') }}
          columns={[
            {
              key: 'tenant',
              title: t('isolation.pools.tenant'),
              render: (_value, row) => <Typography.Text code>{row.tenantCode}</Typography.Text>,
            },
            { key: 'status', title: t('isolation.pools.status'), render: (_value, row) => <PoolStatus status={row.status} /> },
            { key: 'database', title: t('isolation.pools.database'), render: (_value, row) => <Typography.Text code>{row.database}</Typography.Text> },
            {
              key: 'size',
              title: t('isolation.pools.size'),
              align: 'right',
              render: (_value, row) => (row.databaseSizeBytes === null ? '—' : formatBytes(row.databaseSizeBytes, language)),
            },
            { key: 'active', title: t('isolation.pools.active'), align: 'right', dataIndex: 'activeConnections' },
            { key: 'idle', title: t('isolation.pools.idle'), align: 'right', dataIndex: 'idleConnections' },
            {
              key: 'max',
              title: t('isolation.pools.max'),
              align: 'right',
              render: (_value, row) => (row.maxConnections < 0 ? t('isolation.pools.noLimit') : row.maxConnections),
            },
            { key: 'lastUsed', title: t('isolation.pools.lastUsed'), render: (_value, row) => formatDateTime(row.lastUsedAt, { seconds: true }) },
            { key: 'evict', title: t('isolation.pools.evictAfter'), render: (_value, row) => formatDateTime(row.evictAfter) },
          ]}
        />
      )}
    </IsolationBlock>
  );
}
