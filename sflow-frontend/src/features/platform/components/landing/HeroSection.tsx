/**
 * Phần mở đầu trang giới thiệu: tiêu đề nói lợi ích, câu mô tả, hai nút (đăng ký tư vấn, xem demo), ba điểm nổi bật và lối
 * vào cho người đã có tài khoản; bên phải là hình động một đơn đang chạy qua các bước duyệt.
 */
import { CloudOutlined, LockOutlined, NodeIndexOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { HeroMockup } from './HeroMockup';

/** Ba điểm nổi bật dưới nút: biểu tượng + khoá dịch. */
const HIGHLIGHTS: { icon: ReactNode; key: 'noInstall' | 'steps' | 'isolation' }[] = [
  { icon: <CloudOutlined />, key: 'noInstall' },
  { icon: <NodeIndexOutlined />, key: 'steps' },
  { icon: <LockOutlined />, key: 'isolation' },
];

/** Props của `HeroSection`. */
interface HeroSectionProps {
  /** Mã neo của phần. */
  id: string;
  /** Bấm "Đăng ký tư vấn". */
  onContact: () => void;
  /** Bấm "Xem demo". */
  onDemo: () => void;
  /** Bấm "Đăng nhập" ở dòng dành cho người đã có tài khoản. */
  onLogin: () => void;
}

/** Phần mở đầu trang giới thiệu. */
export function HeroSection({ id, onContact, onDemo, onLogin }: HeroSectionProps) {
  const { t } = useTranslation('a_platform');
  return (
    <section id={id} className="sl-hero">
      <div className="sl-container sl-hero-grid">
        <div className="sl-hero-copy">
          <span className="sl-eyebrow">{t('landing.hero.eyebrow')}</span>
          <h1 data-page-title>{t('landing.heroTitle')}</h1>
          <p className="sl-hero-sub">{t('landing.heroSubtitle')}</p>
          <div className="sl-hero-ctas">
            <Button type="primary" size="large" onClick={onContact}>
              {t('landing.heroContact')}
            </Button>
            <Button size="large" onClick={onDemo}>
              {t('landing.hero.watchDemo')}
            </Button>
          </div>
          <ul className="sl-highlights">
            {HIGHLIGHTS.map((item) => (
              <li key={item.key}>
                <span className="sl-highlight-icon" aria-hidden>
                  {item.icon}
                </span>
                {t(`landing.hero.highlight.${item.key}`)}
              </li>
            ))}
          </ul>
          <p className="sl-muted sl-hero-login">
            {t('landing.hero.haveAccount')}{' '}
            <Button type="link" onClick={onLogin} className="sl-inline-link">
              {t('landing.login')}
            </Button>
          </p>
        </div>
        <HeroMockup />
      </div>
    </section>
  );
}
