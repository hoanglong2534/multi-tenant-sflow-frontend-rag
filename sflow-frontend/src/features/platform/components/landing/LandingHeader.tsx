/**
 * Đầu trang dính của trang giới thiệu: logo, menu tới các phần, đổi ngôn ngữ, nút "Đăng nhập" (mở hộp nhập mã doanh nghiệp)
 * và nút chính "Đăng ký tư vấn". Màn hẹp thì menu gom vào ngăn kéo mở bằng nút ☰.
 */
import { MenuOutlined } from '@ant-design/icons';
import { Button, Drawer, Grid } from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { useScrolledFlag } from '@/lib/motion';

/** Một mục menu: mã neo của phần và khoá dịch nhãn. */
export interface LandingNavItem {
  /** Mã neo của phần. */
  id: string;
  /** Khoá dịch nhãn mục menu. */
  labelKey: string;
}

/** Props của `LandingHeader`. */
interface LandingHeaderProps {
  /** Các mục menu, theo thứ tự hiện. */
  items: LandingNavItem[];
  /** Cuộn tới một phần. */
  onNavigate: (id: string) => void;
  /** Mở hộp đăng nhập. */
  onLogin: () => void;
  /** Bấm "Đăng ký tư vấn". */
  onContact: () => void;
}

/** Đầu trang dính của trang giới thiệu. */
export function LandingHeader({ items, onNavigate, onLogin, onContact }: LandingHeaderProps) {
  const { t } = useTranslation('a_platform');
  const screens = Grid.useBreakpoint();
  const headerRef = useRef<HTMLElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useScrolledFlag(headerRef);
  // `lg` chưa đo xong ở lần vẽ đầu (undefined) thì coi là màn rộng — tránh nháy nút ☰ trên máy tính
  const isWide = screens.lg ?? true;

  /** Bấm mục menu: cuộn tới phần đó và đóng ngăn kéo nếu đang mở. */
  const go = (id: string) => {
    setDrawerOpen(false);
    onNavigate(id);
  };

  const links = items.map((item) => (
    <a
      key={item.id}
      href={`#${item.id}`}
      className="sl-nav-link"
      onClick={(event) => {
        event.preventDefault();
        go(item.id);
      }}
    >
      {t(item.labelKey)}
    </a>
  ));

  return (
    // `sflow-topbar`: dùng lại hiệu ứng nền đặc → kính mờ có bóng khi cuộn của thanh trên khung trang (motion.css)
    <header ref={headerRef} className="sl-header sflow-topbar">
      <div className="sl-container sl-header-inner">
        <BrandMark size="md" />
        {isWide ? (
          <>
            <nav aria-label={t('landing.navLabel')} className="sl-nav">
              {links}
            </nav>
            <div className="sl-header-actions">
              <LanguageSwitcher compact />
              <Button onClick={onLogin} data-testid="landing-open-login">
                {t('landing.login')}
              </Button>
              <Button type="primary" onClick={onContact}>
                {t('landing.cta.contact')}
              </Button>
            </div>
          </>
        ) : (
          <div className="sl-header-actions">
            <Button onClick={onLogin} data-testid="landing-open-login">
              {t('landing.login')}
            </Button>
            <Button icon={<MenuOutlined />} aria-label={t('landing.openMenu')} onClick={() => setDrawerOpen(true)} />
          </div>
        )}
      </div>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} placement="right" width={300} title={<BrandMark size="sm" />}>
        <nav aria-label={t('landing.navLabel')} className="sl-nav sl-nav-vertical">
          {links}
        </nav>
        <div className="sl-drawer-actions">
          <LanguageSwitcher />
          <Button
            type="primary"
            block
            size="large"
            onClick={() => {
              setDrawerOpen(false);
              onContact();
            }}
          >
            {t('landing.cta.contact')}
          </Button>
        </div>
      </Drawer>
    </header>
  );
}
