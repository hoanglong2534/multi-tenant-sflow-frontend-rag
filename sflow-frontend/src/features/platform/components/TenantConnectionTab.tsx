/**
 * SCR-15 tab Kết nối dữ liệu (02 SCR-15 mục d, e): máy chủ, cổng, tên vùng dữ liệu, tài khoản truy cập; mật khẩu LUÔN che
 * `••••••••` — không bao giờ hiện giá trị thật, kể cả với System Admin (NFR-15). Phiên bản cấu trúc khác bản mới nhất thì
 * đánh dấu kèm nút sang SCR-22. Nút *Kiểm tra*: kết nối được → thời gian phản hồi; không được → MSG-51 kèm gợi ý, không hiện
 * lỗi thô của hệ quản trị dữ liệu (NFR-27). Nút *Sao lưu ngay* → SCR-23.
 */
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { Alert, Button, Descriptions, Flex, Space, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { pathOf } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';

import { useTestConnection } from '../api/platformQueries';
import type { TenantConnection } from '../types/tenant';

/** Chuỗi che mật khẩu — độ dài cố định, không lộ độ dài mật khẩu thật. */
const MASKED_PASSWORD = '••••••••';

/** Props của `TenantConnectionTab`. */
interface TenantConnectionTabProps {
  /** Khoá tenant. */
  tenantId: number;
  /** Thông số kết nối. */
  connection: TenantConnection;
}

/** Tab Kết nối dữ liệu của SCR-15. */
export function TenantConnectionTab({ tenantId, connection }: TenantConnectionTabProps) {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const test = useTestConnection(tenantId);
  const outdated = connection.schemaVersion !== null && connection.schemaVersion !== connection.latestSchemaVersion;
  const result = test.data;

  const schemaValue = connection.schemaVersion ? (
    <Space>
      <span>V{connection.schemaVersion}</span>
      {outdated ? (
        <>
          <Typography.Text type="warning">{t('detail.connection.outdated', { latest: connection.latestSchemaVersion })}</Typography.Text>
          <Button size="small" onClick={() => navigate(`${pathOf('SCR-22')}?tenantId=${tenantId}`)}>
            {t('detail.connection.toUpgrades')}
          </Button>
        </>
      ) : null}
    </Space>
  ) : (
    '—'
  );

  return (
    <Flex vertical gap={token.margin}>
      <Descriptions
        column={{ xs: 1, md: 2 }}
        size="small"
        bordered
        items={[
          { key: 'host', label: t('detail.connection.host'), children: connection.host },
          { key: 'port', label: t('detail.connection.port'), children: connection.port },
          { key: 'db', label: t('detail.connection.dbName'), children: <Typography.Text code>{connection.dbName}</Typography.Text> },
          { key: 'user', label: t('detail.connection.dbUser'), children: connection.dbUser },
          { key: 'password', label: t('detail.connection.password'), children: <span aria-label={t('detail.connection.passwordHidden')}>{MASKED_PASSWORD}</span> },
          { key: 'schema', label: t('detail.connection.schema'), children: schemaValue },
        ]}
      />
      <Flex align="center" gap={token.marginSM} wrap>
        <Button loading={test.isPending} onClick={() => test.mutate()}>
          {t('detail.connection.test')}
        </Button>
        <Button onClick={() => navigate(`${pathOf('SCR-23')}?tenantId=${tenantId}`)}>{t('detail.connection.backupNow')}</Button>
        {result?.reachable ? (
          <Typography.Text type="success">
            <CheckCircleFilled /> {t('detail.connection.reachable', { ms: result.latencyMs ?? 0 })}
          </Typography.Text>
        ) : null}
      </Flex>
      {result && !result.reachable ? (
        <Alert
          type="error"
          showIcon
          icon={<CloseCircleFilled />}
          message={<MessageText code="MSG-51" />}
          description={result.hint}
        />
      ) : null}
    </Flex>
  );
}
