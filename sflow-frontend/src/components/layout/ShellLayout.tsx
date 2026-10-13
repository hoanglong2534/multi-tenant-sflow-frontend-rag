/**
 * Khung chung của HAI cây (SCR-08): thanh bên 240 px · thanh trên 72 px · vùng nội dung (mẫu Figma).
 * Dưới 768 px menu bên thu thành ngăn kéo phủ lên nội dung; chuông và menu tài khoản luôn nhìn thấy (02 SCR-08 mục c).
 * AdminLayout và TenantLayout chỉ khác nhau phần nhận diện và nguồn menu — không lặp lại khung này.
 */
import { Drawer, Flex, Grid, Layout, theme } from 'antd';
import type { ReactNode } from 'react';
import { Outlet } from 'react-router-dom';

import { useUiStore } from '@/lib/store/uiStore';
import { layoutSize } from '@/lib/theme/tokens';

import type { MenuEntry } from './menu/menuTypes';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useCurrentScreen } from './useCurrentScreen';

interface ShellLayoutProps {
  tree: 'admin' | 'tenant';
  brand: ReactNode;
  menu: readonly MenuEntry[];
  tenantCode: string | null;
}

export function ShellLayout({ tree, brand, menu, tenantCode }: ShellLayoutProps) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const isDesktop = screens.md ?? true;
  const { mobileMenuOpen, setMobileMenuOpen } = useUiStore();
  const current = useCurrentScreen(tree);
  const currentGroup = menu.find((entry) => entry.code === current)?.group ?? null;

  const sidebar = (
    <Flex vertical style={{ height: '100%' }}>
      <Flex align="center" style={{ height: layoutSize.headerHeight, paddingInline: token.paddingLG }}>
        {brand}
      </Flex>
      <Sidebar
        tree={tree}
        entries={menu}
        tenantCode={tenantCode}
        selected={current}
        onNavigate={() => setMobileMenuOpen(false)}
      />
    </Flex>
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {isDesktop ? (
        <Layout.Sider
          width={layoutSize.siderWidth}
          style={{ borderInlineEnd: `${token.lineWidth}px ${token.lineType} ${token.colorBorder}`, position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}
        >
          {sidebar}
        </Layout.Sider>
      ) : (
        <Drawer
          placement="left"
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          width={layoutSize.siderWidth}
          styles={{ body: { padding: 0 } }}
        >
          {sidebar}
        </Drawer>
      )}
      <Layout>
        <Layout.Header
          style={{
            borderBottom: `${token.lineWidth}px ${token.lineType} ${token.colorBorder}`,
            paddingInline: isDesktop ? token.paddingXL : token.padding,
            position: 'sticky',
            top: 0,
            zIndex: 10,
          }}
        >
          <TopBar
            tree={tree}
            tenantCode={tenantCode}
            current={current}
            currentGroup={currentGroup}
            onOpenMenu={() => setMobileMenuOpen(true)}
          />
        </Layout.Header>
        <Layout.Content>
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
