/**
 * Thanh trên cùng của khung trang (mẫu Figma): nút menu (điện thoại) · đường dẫn phân cấp · ô tìm mã đơn · chuông ·
 * ngôn ngữ · tài khoản. Ô tìm mã đơn: TicketCodeSearch (chỉ khu doanh nghiệp) — màn hẹp thu thành nút kính lúp, bấm thì mở
 * ô tìm trong ngăn kéo trên cùng. Chuông: NotificationBell.
 */
import { MenuOutlined, SearchOutlined } from '@ant-design/icons';
import { Breadcrumb, Button, Drawer, Flex, Grid, theme, type InputRef } from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { screenOf, type MenuGroup, type ScreenCode } from '@/config/screens';
import { layoutSize } from '@/lib/theme/tokens';

import { AccountMenu } from './AccountMenu';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NotificationBell } from './NotificationBell';
import { TicketCodeSearch } from './TicketCodeSearch';

/** Tham số của thanh trên. */
interface TopBarProps {
  /** Khu quản trị nền tảng hay khu doanh nghiệp — quyết định ô tìm mã đơn và chuông. */
  tree: 'admin' | 'tenant';
  /** Mã doanh nghiệp; `null` ở khu quản trị nền tảng. */
  tenantCode: string | null;
  /** Màn đang mở, hiện ở cuối đường dẫn; `null` khi không xác định. */
  current: ScreenCode | null;
  /** Nhóm menu chứa màn đang mở, hiện ở giữa đường dẫn. */
  currentGroup: MenuGroup | null;
  /** Mở menu dạng ngăn kéo khi màn hẹp. */
  onOpenMenu: () => void;
}

/** Thanh trên cùng của khung trang. */
export function TopBar({ tree, tenantCode, current, currentGroup, onOpenMenu }: TopBarProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<InputRef>(null);
  // Ô tìm đầy đủ chỉ vừa thanh trên từ khổ lg; hẹp hơn thì thu thành nút
  const showSearchButton = tree === 'tenant' && !screens.lg;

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
        {tree === 'tenant' && screens.lg ? <TicketCodeSearch width={layoutSize.topBarSearchWidth} /> : null}
        {showSearchButton ? (
          <Button type="text" shape="circle" icon={<SearchOutlined />} aria-label={t('common:layout.searchTicketTitle')} onClick={() => setSearchOpen(true)} />
        ) : null}
        <NotificationBell tree={tree} tenantCode={tenantCode} />
        <LanguageSwitcher compact />
        <AccountMenu tree={tree} />
      </Flex>
      {showSearchButton ? (
        <Drawer
          placement="top"
          height="auto"
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          destroyOnHidden
          // Ngăn kéo mở xong thì đặt con trỏ vào ô tìm (đặt lúc gắn thì hụt — ngăn kéo còn đang trượt ra)
          autoFocus={false}
          afterOpenChange={(opened) => {
            if (opened) searchInputRef.current?.focus();
          }}
          title={t('common:layout.searchTicketTitle')}
        >
          <TicketCodeSearch width="100%" inputRef={searchInputRef} hideShortcut onFound={() => setSearchOpen(false)} />
        </Drawer>
      ) : null}
    </Flex>
  );
}
