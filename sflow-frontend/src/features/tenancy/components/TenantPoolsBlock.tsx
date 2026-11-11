/**
 * Khối ① (khu nền tảng) của trang Kiểm chứng cô lập — các bể kết nối tới CSDL doanh nghiệp đang mở: mỗi bể một doanh
 * nghiệp, dựng khi có người đăng nhập, thu hồi sau 30 phút nhàn rỗi. Trình diễn: mở khối này trước và sau khi doanh nghiệp
 * thứ hai đăng nhập — một bể mới xuất hiện.
 */
import { Alert, Button, Flex, Table, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { formatDateTime } from '@/utils/format/dateTime';

import { useTenantPools } from '../api/isolationQueries';
import type { TenantPool } from '../types/isolation';

import { IsolationBlock } from './IsolationBlock';

/** Khối ① của cây quản trị nền tảng. */
export function TenantPoolsBlock() {
  const { t } = useTranslation(['common']);
  const pools = useTenantPools(true);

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
          loading={pools.isLoading}
          dataSource={pools.data ?? []}
          locale={{ emptyText: t('isolation.pools.empty') }}
          columns={[
            {
              key: 'tenant',
              title: t('isolation.pools.tenant'),
              render: (_value, row) => <Typography.Text code>{row.tenantCode}</Typography.Text>,
            },
            { key: 'status', title: t('isolation.pools.status'), dataIndex: 'status' },
            { key: 'database', title: t('isolation.pools.database'), dataIndex: 'database' },
            { key: 'size', title: t('isolation.pools.size'), dataIndex: 'databaseSize' },
            { key: 'active', title: t('isolation.pools.active'), dataIndex: 'activeConnections' },
            { key: 'idle', title: t('isolation.pools.idle'), dataIndex: 'idleConnections' },
            { key: 'max', title: t('isolation.pools.max'), dataIndex: 'maxConnections' },
            { key: 'lastUsed', title: t('isolation.pools.lastUsed'), render: (_value, row) => formatDateTime(row.lastUsedAt, { seconds: true }) },
            { key: 'evict', title: t('isolation.pools.evictAfter'), render: (_value, row) => formatDateTime(row.evictAfter) },
          ]}
        />
      )}
    </IsolationBlock>
  );
}
