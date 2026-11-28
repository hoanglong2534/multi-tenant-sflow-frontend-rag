/**
 * Chân trang giới thiệu: logo và câu giới thiệu, liên kết nhanh tới các phần, thông tin liên hệ, chính sách bảo mật và lối vào
 * trang đăng nhập quản trị nền tảng, dòng bản quyền.
 */
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { pathOf } from '@/config/screens';

import type { LandingNavItem } from './LandingHeader';

/** Props của `LandingFooter`. */
interface LandingFooterProps {
  /** Các mục liên kết nhanh (cùng danh sách menu đầu trang). */
  items: LandingNavItem[];
  /** Cuộn tới một phần. */
  onNavigate: (id: string) => void;
  /** Mở hộp đăng nhập doanh nghiệp. */
  onLogin: () => void;
  /** Mở hộp chính sách bảo mật. */
  onPrivacy: () => void;
}

/** Chân trang giới thiệu. */
export function LandingFooter({ items, onNavigate, onLogin, onPrivacy }: LandingFooterProps) {
  const { t } = useTranslation('a_platform');
  return (
    <footer className="sl-footer">
      <div className="sl-container sl-footer-grid">
        <div>
          <BrandMark size="md" />
          <p className="sl-footer-tagline">{t('landing.footerTagline')}</p>
        </div>
        <nav aria-label={t('landing.footerLinks')}>
          <h3>{t('landing.footerLinks')}</h3>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigate(item.id);
                  }}
                >
                  {t(item.labelKey)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h3>{t('landing.contact.infoTitle')}</h3>
          <ul>
            <li>
              <a href={`mailto:${t('landing.contactInfo.email')}`}>{t('landing.contactInfo.email')}</a>
            </li>
            <li>{t('landing.contactInfo.phone')}</li>
          </ul>
        </div>
        <div>
          <h3>{t('landing.footerAccount')}</h3>
          <ul>
            <li>
              <Button type="link" className="sl-footer-button" onClick={onLogin}>
                {t('landing.footerTenantLogin')}
              </Button>
            </li>
            <li>
              <TransitionLink to={pathOf('SCR-01')}>{t('landing.platformLogin')}</TransitionLink>
            </li>
            <li>
              <Button type="link" className="sl-footer-button" onClick={onPrivacy}>
                {t('landing.privacy.title')}
              </Button>
            </li>
          </ul>
        </div>
      </div>
      <div className="sl-container sl-footer-bottom">{t('landing.footer', { year: new Date().getFullYear() })}</div>
    </footer>
  );
}
