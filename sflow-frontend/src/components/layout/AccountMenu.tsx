/** Menu tài khoản trên thanh trên cùng: Hồ sơ cá nhân (chỉ khu doanh nghiệp) · Đổi mật khẩu · Đăng xuất. */
import { KeyOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Button, Dropdown, Flex, theme, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';

import { VisuallyHidden } from '@/components/a11y/VisuallyHidden';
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
  const showName = !isPhone && Boolean(user?.fullName);
  // Tên đọc lấy từ chữ trên nút (họ tên) cộng phần chữ ẩn "— Tài khoản", không đặt aria-label: aria-label không chứa đúng chữ
  // đang hiện (kể cả chữ cái trong ảnh đại diện) thì người dùng điều khiển bằng giọng nói gọi tên nút không trúng
  const hiddenLabel = showName ? ` — ${t('layout.account')}` : t('layout.account');
  return (
    <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
      <Button type="text" className="sflow-press" style={{ height: 'auto', paddingInline: token.paddingXS }}>
        <Flex align="center" gap={token.marginXS}>
          {showName ? <Typography.Text strong>{user?.fullName}</Typography.Text> : null}
          <VisuallyHidden>{hiddenLabel}</VisuallyHidden>
          <Avatar aria-hidden style={{ background: token.colorPrimary }}>{initial}</Avatar>
        </Flex>
      </Button>
    </Dropdown>
  );
}
