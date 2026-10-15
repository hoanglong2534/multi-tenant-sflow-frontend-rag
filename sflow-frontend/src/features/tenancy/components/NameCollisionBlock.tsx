/**
 * Khối ④ của trang Kiểm chứng cô lập — đối chiếu trùng tên giữa các doanh nghiệp, chỉ quản trị viên nền tảng: tra cùng một
 * mã đơn vị và tên đăng nhập ở mọi doanh nghiệp đang hoạt động, liệt kê doanh nghiệp nào có, nào không. Từ hai doanh nghiệp cùng có →
 * kết luận *cùng tồn tại, không xung đột, không bên nào nhìn thấy bên kia*. Máy chủ chỉ đếm, không đọc nội dung, không ghi.
 */
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Table, theme, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';

import { useNameCollision } from '../api/isolationQueries';
import type { NameCollisionRow } from '../types/isolation';

import { IsolationBlock } from './IsolationBlock';
import { useTimedAction } from './useTimedAction';

/** Mã đơn vị điền sẵn để trình diễn nhanh. */
const DEFAULT_DEPT_CODE = 'KD';
const DEPT_CODE_MAX = 30;
const USERNAME_MAX = 50;
/** Bề rộng hai ô nhập. */
const INPUT_WIDTH = 220;
/** Cần ít nhất hai tenant cùng có thì mới là "trùng". */
const MIN_TENANTS_FOR_COLLISION = 2;

/** Ô ✓ / ✗ / — của một tiêu chí; `null` = không đối chiếu tiêu chí này. */
function ExistsCell({ exists }: { exists: boolean | null }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  if (exists === null) return <Typography.Text type="secondary">—</Typography.Text>;
  return exists ? (
    <CheckOutlined style={{ color: token.colorSuccess }} aria-label={t('isolation.collision.exists')} />
  ) : (
    <CloseOutlined style={{ color: token.colorTextQuaternary }} aria-label={t('isolation.collision.absent')} />
  );
}

/** Khối ④ của cây quản trị nền tảng. */
export function NameCollisionBlock() {
  const { t } = useTranslation(['common']);
  const { token } = theme.useToken();
  const [deptCode, setDeptCode] = useState(DEFAULT_DEPT_CODE);
  const [username, setUsername] = useState('');
  const check = useNameCollision();
  const timer = useTimedAction();
  const rows = check.data;
  const canRun = deptCode.trim() !== '' || username.trim() !== '';

  const run = () => {
    // Lỗi đã hiện tại chỗ qua `check.error` — chỉ nuốt để không thành lỗi chưa xử lý
    void timer.run(() => check.mutateAsync({ deptCode, username })).catch(() => undefined);
  };

  const deptCount = rows?.filter((row) => row.deptCodeExists).length ?? 0;
  const userCount = rows?.filter((row) => row.usernameExists).length ?? 0;
  const hasCollision = deptCount >= MIN_TENANTS_FOR_COLLISION || userCount >= MIN_TENANTS_FOR_COLLISION;

  return (
    <IsolationBlock marker="④" title={t('isolation.collision.title')} claim={t('isolation.collision.claim')}>
      <Flex align="flex-end" gap={token.marginSM} wrap>
        <Flex vertical gap={token.marginXXS}>
          <label htmlFor="collision-dept">{t('isolation.collision.deptCode')}</label>
          <Input id="collision-dept" value={deptCode} maxLength={DEPT_CODE_MAX} onChange={(event) => setDeptCode(event.target.value)} style={{ width: INPUT_WIDTH }} />
        </Flex>
        <Flex vertical gap={token.marginXXS}>
          <label htmlFor="collision-username">{t('isolation.collision.username')}</label>
          <Input
            id="collision-username"
            value={username}
            maxLength={USERNAME_MAX}
            onChange={(event) => setUsername(event.target.value)}
            style={{ width: INPUT_WIDTH }}
            autoComplete="off"
          />
        </Flex>
        <Button type="primary" disabled={!canRun} loading={check.isPending} onClick={run}>
          {t('isolation.collision.run')}
        </Button>
      </Flex>
      {check.error ? <Alert type="error" showIcon message={<MessageText code="MSG-50" />} /> : null}
      {rows && !check.isPending ? (
        <Flex vertical gap={token.marginXS} data-testid="collision-result">
          <Table<NameCollisionRow>
            rowKey="tenantCode"
            size="small"
            pagination={false}
            dataSource={rows}
            columns={[
              { key: 'tenant', title: t('isolation.collision.tenant'), render: (_value, row) => <Typography.Text code>{row.tenantCode}</Typography.Text> },
              { key: 'dept', title: t('isolation.collision.deptColumn', { code: deptCode.trim() || '—' }), render: (_value, row) => <ExistsCell exists={row.deptCodeExists} /> },
              { key: 'user', title: t('isolation.collision.userColumn', { username: username.trim() || '—' }), render: (_value, row) => <ExistsCell exists={row.usernameExists} /> },
            ]}
          />
          <Alert
            type={hasCollision ? 'success' : 'info'}
            showIcon
            message={hasCollision ? t('isolation.collision.coexist', { dept: deptCount, users: userCount }) : t('isolation.collision.noCollision')}
          />
          {timer.elapsedMs !== null ? <Typography.Text type="secondary">{t('isolation.elapsed', { ms: timer.elapsedMs })}</Typography.Text> : null}
        </Flex>
      ) : null}
    </IsolationBlock>
  );
}
