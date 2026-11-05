/**
 * Trang giới thiệu công khai ở `/` khi chưa đăng nhập — cửa vào cho doanh nghiệp chưa dùng dịch vụ: lợi ích, so sánh trước /
 * sau, demo sản phẩm tương tác bằng dữ liệu giả, ba bước sử dụng, tính năng, ví dụ theo phòng ban, bảng giá, hỏi đáp và form
 * đăng ký tư vấn. Nút "Đăng nhập" trên đầu trang mở hộp nhập mã doanh nghiệp.
 * Tài liệu đặc tả chưa có trang này — giao diện làm thêm (SCR-70).
 */
import { Form, theme } from 'antd';
import { useCallback, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { useViewport } from '@/hooks/useViewport';
import { getMotionPreferences } from '@/lib/motion';

import { BeforeAfterSection } from '../components/landing/BeforeAfterSection';
import { ContactSection } from '../components/landing/ContactSection';
import type { ContactFormValues } from '../components/landing/ContactRequestForm';
import type { DemoTab } from '../components/landing/demo/demoData';
import { DemoSection } from '../components/landing/demo/DemoSection';
import { FaqSection, type FaqKey } from '../components/landing/FaqSection';
import { FeaturesSection } from '../components/landing/FeaturesSection';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorks } from '../components/landing/HowItWorks';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LandingHeader, type LandingNavItem } from '../components/landing/LandingHeader';
import { LoginModal } from '../components/landing/LoginModal';
import { MobileCtaBar } from '../components/landing/MobileCtaBar';
import { PricingSection } from '../components/landing/PricingSection';
import { PrivacyModal } from '../components/landing/PrivacyModal';
import { LandingSection } from '../components/landing/LandingSection';
import { UseCases } from '../components/landing/UseCases';
import '../components/landing/landing.css';

/** Mã neo các phần — liên kết trên đầu trang, chân trang trỏ tới. */
const SECTION_ID = {
  hero: 'gioi-thieu',
  demo: 'demo',
  features: 'tinh-nang',
  pricing: 'bang-gia',
  faq: 'hoi-dap',
  contact: 'lien-he',
} as const;

/** Menu đầu trang và liên kết nhanh ở chân trang. */
const NAV_ITEMS: LandingNavItem[] = [
  { id: SECTION_ID.features, labelKey: 'landing.navFeatures' },
  { id: SECTION_ID.demo, labelKey: 'landing.navDemo' },
  { id: SECTION_ID.pricing, labelKey: 'landing.navPricing' },
  { id: SECTION_ID.faq, labelKey: 'landing.navFaq' },
  { id: SECTION_ID.contact, labelKey: 'landing.navContact' },
];

/** Cuộn tới một phần theo mã neo; giảm chuyển động thì nhảy thẳng, không cuộn mượt. */
function scrollToSection(id: string) {
  const behavior = getMotionPreferences().reduced ? 'auto' : 'smooth';
  document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
}

/** Trang giới thiệu công khai. */
export function LandingPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  const [contactForm] = Form.useForm<ContactFormValues>();
  const [demoTab, setDemoTab] = useState<DemoTab>('form');
  const [faqOpen, setFaqOpen] = useState<FaqKey | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const goToContact = useCallback(() => scrollToSection(SECTION_ID.contact), []);

  /** "Chọn gói này" ở bảng giá: điền gói vào form rồi cuộn tới form. */
  const choosePackage = (packageId: number) => {
    contactForm.setFieldValue('packageId', packageId);
    goToContact();
  };

  /** Liên kết "Xem demo" ở các phần khác: mở đúng cảnh rồi cuộn tới phần demo. */
  const openDemo = (tab: DemoTab) => {
    setDemoTab(tab);
    scrollToSection(SECTION_ID.demo);
  };

  /** Thẻ "dữ liệu tách riêng": mở câu hỏi về bảo mật ở phần hỏi đáp. */
  const openSecurityFaq = () => {
    setFaqOpen('security');
    scrollToSection(SECTION_ID.faq);
  };

  // Màu của trang lấy từ token giao diện, đưa thành biến CSS cho landing.css dùng
  const cssVariables = {
    '--sl-primary': token.colorPrimary,
    '--sl-primary-soft': token.colorPrimaryBg,
    '--sl-primary-border': token.colorPrimaryBorder,
    '--sl-text': token.colorText,
    '--sl-text-2': token.colorTextSecondary,
    '--sl-text-3': token.colorTextTertiary,
    '--sl-border': token.colorBorderSecondary,
    '--sl-bg': token.colorBgLayout,
    '--sl-card': token.colorBgContainer,
    '--sl-success': token.colorSuccess,
    '--sl-success-text': token.colorSuccessText,
    '--sl-success-bg': token.colorSuccessBg,
    '--sl-warning-text': token.colorWarningText,
    '--sl-warning-bg': token.colorWarningBg,
    '--sl-error': token.colorError,
    '--sl-error-bg': token.colorErrorBg,
    '--sl-radius': `${token.borderRadiusLG}px`,
  } as CSSProperties;

  return (
    <div className={`sl-root${isPhone ? ' is-phone' : ''}`} style={cssVariables}>
      <LandingHeader items={NAV_ITEMS} onNavigate={scrollToSection} onLogin={() => setLoginOpen(true)} onContact={goToContact} />
      <main data-testid="landing-page">
        <HeroSection id={SECTION_ID.hero} onContact={goToContact} onDemo={() => scrollToSection(SECTION_ID.demo)} onLogin={() => setLoginOpen(true)} />
        <BeforeAfterSection />
        <DemoSection id={SECTION_ID.demo} tab={demoTab} onTabChange={setDemoTab} onContact={goToContact} />
        <HowItWorks onOpenDemo={openDemo} />
        <FeaturesSection id={SECTION_ID.features} onOpenDemo={openDemo} onOpenSecurityFaq={openSecurityFaq} />
        <UseCases />
        <LandingSection id={SECTION_ID.pricing} title={t('landing.pricingTitle')} subtitle={t('landing.pricing.subtitle')}>
          <PricingSection onChoose={choosePackage} />
          <p className="sl-muted sl-center sl-pricing-note">{t('landing.pricingNote')}</p>
        </LandingSection>
        <FaqSection id={SECTION_ID.faq} openKey={faqOpen} onOpenChange={setFaqOpen} />
        <ContactSection id={SECTION_ID.contact} form={contactForm} />
      </main>
      <LandingFooter items={NAV_ITEMS} onNavigate={scrollToSection} onLogin={() => setLoginOpen(true)} onPrivacy={() => setPrivacyOpen(true)} />
      {isPhone ? <MobileCtaBar hideWhenVisibleIds={[SECTION_ID.hero, SECTION_ID.contact]} onContact={goToContact} /> : null}
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
