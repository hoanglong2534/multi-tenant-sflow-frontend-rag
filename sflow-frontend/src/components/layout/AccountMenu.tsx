/** Menu tài khoản trên thanh trên cùng: Hồ sơ cá nhân (chỉ khu doanh nghiệp) · Đổi mật khẩu · Đăng xuất. */
import { KeyOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Button, Dropdown, Flex, theme, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';

import { pathOf } from '@/config/screens';
import { useViewport } from '@/hooks/useViewport';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { logout } from '@/lib/store/sessionActions';
import { useSessionStore } from '@/lib/store/sessionStore';

/** Nút tài khoản (ảnh + tên) mở menu thả xuống. */
export function AccountMenu({ tree }: { tree: 'admin' | 'tenant' }) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const { isPhone } = useViewport();
  const { user, tenantCode } = useSessionStore(useShallow((s) => ({ user: s.user, tenantCode: s.tenantCode })));
  const params = { tenantCode: tenantCode ?? '' };

  const items: MenuProps['items'] = [
    ...(tree === 'tenant'
      ? [{ key: 'profile', icon: <UserOutlined />, label: t('layout.profile'), onClick: () => navigate(pathOf('SCR-06', params)) }]
      : []),
    {
      key: 'password',
      icon: <KeyOutlined />,
      label: t('layout.changePassword'),
      // Đổi mật khẩu CHỦ ĐỘNG (tuyến đầu tiên của màn đổi mật khẩu trong mỗi cây) — đổi bắt buộc chỉ do RequireAuth đưa tới
      onClick: () => navigate(pathOf('SCR-05', params, tree)),
    },
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, danger: true, label: t('layout.logout'), onClick: () => void logout() },
  ];

  const initial = user?.fullName?.trim().split(/\s+/).pop()?.charAt(0).toUpperCase() ?? '';
  return (
    <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
      <Button type="text" className="sflow-press" aria-label={t('layout.account')} style={{ height: 'auto', paddingInline: token.paddingXS }}>
        <Flex align="center" gap={token.marginXS}>
          {isPhone ? null : <Typography.Text strong>{user?.fullName}</Typography.Text>}
          <Avatar style={{ background: token.colorPrimary }}>{initial}</Avatar>
        </Flex>
      </Button>
    </Dropdown>
  );
}
