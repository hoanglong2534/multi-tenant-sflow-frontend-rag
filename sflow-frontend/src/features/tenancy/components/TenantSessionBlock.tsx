/**
 * SCR-28 khối ① phạm vi tenant — vùng dữ liệu đang phục vụ phiên (EP-01-01, NT-03): mã tenant trong mã thông báo, vùng
 * dữ liệu đang kết nối, người dùng của phiên, số kết nối đang mở và thẻ kết luận KHỚP. Không khớp là sự cố nghiêm trọng:
 * nền đỏ, câu *"Phát hiện sai lệch ngữ cảnh"*.
 */
import { Alert, Button, Descriptions, Skeleton, Tag, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { formatDateTime } from '@/utils/format/dateTime';

import { useIsolationStatus } from '../api/isolationQueries';

import { IsolationBlock } from './IsolationBlock';

/** Khối ① của cây tenant. */
export function TenantSessionBlock() {
  const { t } = useTranslation(['common']);
  const { token } = theme.useToken();
  const status = useIsolationStatus(true);
  const data = status.data;

  let content;
  if (status.isLoading) {
    content = <Skeleton active paragraph={{ rows: 4 }} />;
  } else if (status.error || !data) {
    content = (
      <Alert
        type="error"
        showIcon
        message={<MessageText code="MSG-50" />}
        action={<Button onClick={() => void status.refetch()}>{t('action.retry')}</Button>}
      />
    );
  } else {
    content = (
      <>
        {data.match ? null : <Alert type="error" showIcon message={t('isolation.session.mismatch')} />}
        <Descriptions
          bordered
          size="small"
          column={1}
          items={[
            { key: 'token', label: t('isolation.session.tokenCode'), children: <Typography.Text code>{data.tenantCodeInToken}</Typography.Text> },
            {
              key: 'db',
              label: t('isolation.session.connectedDb'),
              children: <span style={{ fontFamily: token.fontFamilyCode }} data-testid="connected-db">{data.connectedDatabase}</span>,
            },
            { key: 'user', label: t('isolation.session.user'), children: data.sessionUsername },
            { key: 'pool', label: t('isolation.session.connections'), children: `${data.openConnections} / ${data.maxConnections}` },
            {
              key: 'verdict',
              label: t('isolation.session.verdict'),
              children: (
                <Tag color={data.match ? 'success' : 'error'} data-testid="isolation-verdict">
                  {data.match ? t('isolation.session.match') : t('isolation.session.noMatch')}
                </Tag>
              ),
            },
          ]}
        />
        <Typography.Text type="secondary">{t('isolation.checkedAt', { at: formatDateTime(data.checkedAt, { seconds: true }) })}</Typography.Text>
      </>
    );
  }

  return (
    <IsolationBlock marker="①" title={t('isolation.session.title')} claim={t('isolation.session.claim')}>
      {content}
    </IsolationBlock>
  );
}
