/**
 * Khung trang chung của HAI khu: thanh bên 240 px · thanh trên 72 px · vùng nội dung (mẫu Figma).
 * Dưới 768 px menu bên thu thành ngăn kéo phủ lên nội dung; chuông và menu tài khoản luôn nhìn thấy.
 * Màn chỉ dành cho máy tính mở ở cửa sổ hẹp hơn 1280 px thì có dải báo khuyên dùng máy tính trên đầu nội dung.
 * AdminLayout và TenantLayout chỉ khác nhau phần nhận diện và nguồn menu — không lặp lại khung này.
 *
 * Chuyển động (lib/motion/motion.css): vùng nội dung mang tên `sflow-content` cho hiệu ứng chuyển màn, thanh trên mang
 * tên riêng để đứng yên và luôn vẽ trên nội dung; thanh trên đổi sang nền kính mờ khi nội dung cuộn dưới nó.
 * Thanh trên KHÔNG ẩn khi cuộn — chuông và menu tài khoản phải luôn nhìn thấy.
 */
import { Drawer, Flex, Layout, theme } from 'antd';
import { useRef, type ReactNode } from 'react';
import { Outlet } from 'react-router';

import { useViewport } from '@/hooks/useViewport';
import { useScrolledFlag } from '@/lib/motion';
import { useUiStore } from '@/lib/store/uiStore';
import { layoutSize } from '@/lib/theme/tokens';

import { DesktopOnlyNotice } from './DesktopOnlyNotice';
import type { MenuEntry } from './menu/menuTypes';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useCurrentScreen } from './useCurrentScreen';
import { useRouteFocus } from './useRouteFocus';

/** Props của `ShellLayout`. */
interface ShellLayoutProps {
  /** Khu nền tảng hay khu doanh nghiệp. */
  tree: 'admin' | 'tenant';
  /** Nhận diện ở đầu thanh bên. */
  brand: ReactNode;
  /** Các mục menu đã lọc theo quyền. */
  menu: readonly MenuEntry[];
  /** Mã doanh nghiệp của phiên; `null` ở khu nền tảng. */
  tenantCode: string | null;
  /** Dải báo chung hiện trên mọi màn, trên nội dung màn — ví dụ đang xử lý thay theo uỷ quyền. */
  notice?: ReactNode;
}

/** Khung trang: thanh bên, thanh trên, vùng nội dung chứa màn đang mở. */
export function ShellLayout({ tree, brand, menu, tenantCode, notice }: ShellLayoutProps) {
  const { token } = theme.useToken();
  const isDesktop = !useViewport().isPhone;
  const { mobileMenuOpen, setMobileMenuOpen } = useUiStore();
  const current = useCurrentScreen(tree);
  const currentGroup = menu.find((entry) => entry.code === current)?.group ?? null;
  const headerRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  useScrolledFlag(headerRef);
  useRouteFocus(contentRef);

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
          ref={headerRef}
          className="sflow-topbar sflow-vt-topbar"
          style={{
            borderBottom: `${token.lineWidth}px ${token.lineType} ${token.colorBorder}`,
            paddingInline: isDesktop ? token.paddingXL : token.padding,
            position: 'sticky',
            top: 0,
            zIndex: 10,
            // Nền do hai lớp ::before/::after của .sflow-topbar vẽ (đặc → kính mờ khi cuộn)
            background: 'transparent',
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
        <Layout.Content ref={contentRef} className="sflow-vt-content">
          <DesktopOnlyNotice current={current} />
          {notice}
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
