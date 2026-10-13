/**
 * Thanh trên của SCR-08 (mẫu Figma): nút menu (điện thoại) · đường dẫn phân cấp · ô tìm mã đơn · chuông · ngôn ngữ · tài khoản.
 * Ô tìm mã đơn (02 SCR-08 mục g) và số chưa đọc trên chuông (EP-09-02, hỏi vòng 60 giây) là GIỮ CHỖ — lô MOD-08, MOD-09.
 */
import { BellOutlined, MenuOutlined, SearchOutlined } from '@ant-design/icons';
import { Breadcrumb, Button, Flex, Grid, Input, theme, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';

import { pathOf, screenOf, type MenuGroup, type ScreenCode } from '@/config/screens';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { layoutSize } from '@/lib/theme/tokens';

import { AccountMenu } from './AccountMenu';
import { LanguageSwitcher } from './LanguageSwitcher';

interface TopBarProps {
  tree: 'admin' | 'tenant';
  tenantCode: string | null;
  current: ScreenCode | null;
  currentGroup: MenuGroup | null;
  onOpenMenu: () => void;
}

export function TopBar({ tree, tenantCode, current, currentGroup, onOpenMenu }: TopBarProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screens = Grid.useBreakpoint();

  const crumbs = [
    { title: t('common:brand.name') },
    ...(currentGroup ? [{ title: t(`common:menu.group.${currentGroup}`) }] : []),
    ...(current ? [{ title: t(`${screenOf(current).ns}:screens.${current}`) }] : []),
  ];

  return (
    <Flex align="center" justify="space-between" gap={token.margin} style={{ height: '100%' }}>
      <Flex align="center" gap={token.marginSM} style={{ minWidth: 0 }}>
        {!screens.md ? <Button type="text" icon={<MenuOutlined />} aria-label={t('common:layout.openMenu')} onClick={onOpenMenu} /> : null}
        {screens.md ? <Breadcrumb items={crumbs} /> : null}
      </Flex>
      <Flex align="center" gap={token.marginXS}>
        {tree === 'tenant' && screens.lg ? (
          <Tooltip title={t('common:layout.notBuiltYet')}>
            <Input
              disabled
              prefix={<SearchOutlined />}
              placeholder={t('common:layout.searchTicket')}
              style={{ width: layoutSize.topBarSearchWidth }}
            />
          </Tooltip>
        ) : null}
        <Button
          type="text"
          shape="circle"
          icon={<BellOutlined />}
          aria-label={t('common:layout.notifications')}
          onClick={() => navigate(pathOf('SCR-07', { tenantCode: tenantCode ?? '' }, tree))}
        />
        <LanguageSwitcher compact />
        <AccountMenu tree={tree} />
      </Flex>
    </Flex>
  );
}
