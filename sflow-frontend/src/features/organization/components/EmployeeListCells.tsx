/**
 * Các ô của bảng nhân viên (vai trò, thao tác trên dòng) và bộ cột theo cột ẩn đang bật.
 */
import { CrownOutlined, LockOutlined, MoreOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Dropdown, Flex, Space, Tag, theme, Tooltip, Typography } from 'antd';
import type { MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { StatusTag } from '@/components/status/StatusTag';
import { USER_STATUS_TONE } from '@/components/status/statusTones';
import { UserAvatar } from '@/components/user/UserAvatar';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDateTime, formatRelativeTime } from '@/utils/format/dateTime';

import { useUnlockLogin } from '../api/userQueries';
import { type RoleAssignTarget } from './AssignRolesModal';
import { type LockTarget } from './LockUserModal';
import { type ResetPasswordTarget } from './ResetPasswordModal';
import type { UserRow } from '../types/user';

/** Số thẻ vai trò hiện trên một dòng; còn lại gộp thành "+N". */
const VISIBLE_ROLE_TAGS = 2;

/** Khoá cột ẩn "Thư điện tử" — người xem tự bật. */
export const EMAIL_COLUMN = 'email';
/** Khoá cột ẩn "Lần đăng nhập gần nhất" — người xem tự bật. */
export const LAST_LOGIN_COLUMN = 'lastLoginAt';

/** Ô vai trò: tối đa hai thẻ, còn lại gộp "+N" kèm chú giải đủ tên. */
function RoleTags({ row }: { row: UserRow }) {
  const { token } = theme.useToken();
  const shown = row.roles.slice(0, VISIBLE_ROLE_TAGS);
  const hidden = row.roles.slice(VISIBLE_ROLE_TAGS);
  return (
    <Flex wrap gap={token.marginXXS}>
      {shown.map((role) => (
        <Tag key={role.id} style={{ marginInlineEnd: 0 }}>
          {role.roleName}
        </Tag>
      ))}
      {hidden.length > 0 ? (
        <Tooltip title={hidden.map((role) => role.roleName).join(', ')}>
          <Tag style={{ marginInlineEnd: 0 }}>+{hidden.length}</Tag>
        </Tooltip>
      ) : null}
    </Flex>
  );
}

/** Các popup thao tác trên một người đang mở. */
export interface OpenModals {
  /** Người đang mở hộp khoá / mở khoá. */
  lock: LockTarget | null;
  /** Người đang mở hộp đặt lại mật khẩu. */
  reset: ResetPasswordTarget | null;
  /** Những người đang mở hộp gán vai trò hàng loạt. */
  assign: RoleAssignTarget[] | null;
}

/** Menu thao tác trên một dòng: khoá, mở khoá, gỡ khoá tạm, đặt lại mật khẩu — chỉ mục người dùng có quyền. */
function RowActions({ row, onOpen }: { row: UserRow; onOpen: (patch: Partial<OpenModals>) => void }) {
  const { t } = useTranslation('c_org');
  const canLock = usePermission('USER_LOCK');
  const canReset = usePermission('USER_RESET_PASSWORD');
  const unlockLogin = useUnlockLogin();
  const items: MenuProps['items'] = [];
  if (canLock && row.status === 'ACTIVE') {
    items.push({ key: 'lock', label: t('users.lock'), onClick: () => onOpen({ lock: row }) });
  }
  if (canLock && row.status === 'LOCKED') {
    items.push({ key: 'unlock', label: t('users.unlock'), onClick: () => onOpen({ lock: row }) });
  }
  if (canLock && row.lockedUntil) {
    items.push({
      key: 'unlockLogin',
      label: t('users.unlockLogin'),
      onClick: () => unlockLogin.mutate(row.id),
    });
  }
  if (canReset) {
    items.push({ key: 'reset', label: t('users.resetPassword'), onClick: () => onOpen({ reset: row }) });
  }
  if (items.length === 0) return null;
  return (
    <Dropdown menu={{ items }} trigger={['click']}>
      <Button
        size="small"
        icon={<MoreOutlined />}
        aria-label={t('users.rowActions', { name: row.fullName })}
        loading={unlockLogin.isPending}
      />
    </Dropdown>
  );
}

/** Các cột của bảng nhân viên. */
export function useColumns(
  visibleOptional: string[],
  showActions: boolean,
  onOpen: (patch: Partial<OpenModals>) => void,
): ColumnsType<UserRow> {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const language = useSessionStore((state) => state.language);
  const columns: ColumnsType<UserRow> = [
    {
      key: 'fullName',
      title: t('users.fullName'),
      sorter: true,
      render: (_value, row) => (
        <Flex align="center" gap={token.marginSM}>
          <UserAvatar fullName={row.fullName} avatarUrl={row.avatarUrl} />
          <Flex vertical>
            <TransitionLink to={screenPath('SCR-36', { userId: row.id })}>{row.fullName}</TransitionLink>
            <Typography.Text
              type="secondary"
              style={{ fontFamily: token.fontFamilyCode, fontSize: token.fontSizeSM }}
            >
              {row.username}
            </Typography.Text>
          </Flex>
        </Flex>
      ),
    },
  ];
  if (visibleOptional.includes(EMAIL_COLUMN)) {
    columns.push({ key: EMAIL_COLUMN, title: t('users.email'), dataIndex: 'email' });
  }
  columns.push(
    {
      key: 'department',
      title: t('users.department'),
      sorter: true,
      render: (_value, row) => {
        if (!row.department) {
          return (
            <Typography.Text type="warning">
              <WarningOutlined /> {t('users.unassigned')}
            </Typography.Text>
          );
        }
        return (
          <Space size={token.marginXXS}>
            {row.department.deptName}
            {row.department.isManager ? (
              <Tooltip title={t('users.managerHint')}>
                <CrownOutlined aria-label={t('users.managerLabel')} style={{ color: token.colorWarning }} />
              </Tooltip>
            ) : null}
          </Space>
        );
      },
    },
    {
      key: 'position',
      title: t('users.position'),
      sorter: true,
      render: (_value, row) =>
        row.position ? (
          <span>
            {row.position.positionName}{' '}
            <Typography.Text type="secondary">
              {t('users.rank', { n: row.position.rankLevel })}
            </Typography.Text>
          </span>
        ) : (
          <Typography.Text type="secondary">{t('users.unassigned')}</Typography.Text>
        ),
    },
    { key: 'roles', title: t('users.roles'), render: (_value, row) => <RoleTags row={row} /> },
    {
      key: 'status',
      title: t('users.statusColumn'),
      sorter: true,
      render: (_value, row) => (
        <Space size={token.marginXXS}>
          <StatusTag tone={USER_STATUS_TONE[row.status]}>{t(`users.status.${row.status}`)}</StatusTag>
          {row.lockedUntil ? (
            <Tooltip title={t('users.tempLocked', { time: formatDateTime(row.lockedUntil) })}>
              <LockOutlined aria-label={t('users.tempLockedLabel')} style={{ color: token.colorWarning }} />
            </Tooltip>
          ) : null}
        </Space>
      ),
    },
  );
  if (visibleOptional.includes(LAST_LOGIN_COLUMN)) {
    columns.push({
      key: LAST_LOGIN_COLUMN,
      title: t('users.lastLogin'),
      sorter: true,
      render: (_value, row) =>
        row.lastLoginAt ? (
          <Tooltip title={formatDateTime(row.lastLoginAt)}>
            {formatRelativeTime(row.lastLoginAt, language)}
          </Tooltip>
        ) : (
          <Typography.Text type="secondary">{t('users.neverLoggedIn')}</Typography.Text>
        ),
    });
  }
  if (showActions) {
    columns.push({
      key: 'actions',
      title: t('users.actions'),
      width: 72,
      render: (_value, row) => <RowActions row={row} onOpen={onOpen} />,
    });
  }
  return columns;
}
