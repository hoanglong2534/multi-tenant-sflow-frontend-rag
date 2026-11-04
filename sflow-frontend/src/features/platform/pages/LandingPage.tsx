/**
 * Trang giới thiệu công khai ở `/` khi chưa đăng nhập — cửa vào cho doanh nghiệp chưa dùng dịch vụ: giới thiệu, tính năng,
 * bảng giá các gói đang bán, ô nhập mã doanh nghiệp để đăng nhập và form đăng ký tư vấn. Không có đường vào khu quản trị nào.
 * Tài liệu đặc tả chưa có trang này — giao diện làm thêm (SCR-70).
 */
import { ApartmentOutlined, FormOutlined, RobotOutlined, SafetyOutlined } from '@ant-design/icons';
import { Button, Card, Col, Flex, Form, Row, theme, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';

import { ContactRequestForm, type ContactFormValues } from '../components/landing/ContactRequestForm';
import { PricingSection } from '../components/landing/PricingSection';
import { TenantLoginBox } from '../components/landing/TenantLoginBox';

/** Bề rộng tối đa của phần nội dung, px. */
const CONTENT_MAX_WIDTH = 1120;
/** Bề rộng tối đa của thẻ form đăng ký tư vấn, px. */
const CONTACT_MAX_WIDTH = 800;
/** Mã neo của ba khối — liên kết trên đầu trang trỏ tới. */
const SECTION_ID = { features: 'tinh-nang', pricing: 'bang-gia', contact: 'lien-he' } as const;

/** Bốn ý chính của sản phẩm: biểu tượng + khoá dịch tiêu đề, nội dung. */
const FEATURES: { icon: ReactNode; key: 'forms' | 'assign' | 'assistant' | 'isolation' }[] = [
  { icon: <FormOutlined />, key: 'forms' },
  { icon: <ApartmentOutlined />, key: 'assign' },
  { icon: <RobotOutlined />, key: 'assistant' },
  { icon: <SafetyOutlined />, key: 'isolation' },
];

/** Cuộn mượt tới một khối theo mã neo. */
function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Một khối nội dung có tiêu đề, giới hạn bề rộng ở giữa trang. */
function Section({ id, title, children }: { id?: string; title?: ReactNode; children: ReactNode }) {
  const { token } = theme.useToken();
  return (
    <section id={id} style={{ boxSizing: 'border-box', width: '100%', maxWidth: CONTENT_MAX_WIDTH, margin: '0 auto', padding: `${token.paddingXL}px ${token.padding}px`, scrollMarginTop: token.margin }}>
      {title ? (
        <Typography.Title level={2} style={{ marginTop: 0, textAlign: 'center' }}>
          {title}
        </Typography.Title>
      ) : null}
      {children}
    </section>
  );
}

/** Trang giới thiệu công khai. */
export function LandingPage() {
  const { t } = useTranslation('a_platform');
  const { token } = theme.useToken();
  const [contactForm] = Form.useForm<ContactFormValues>();

  /** "Chọn gói này" ở bảng giá: điền gói vào form rồi cuộn tới form. */
  const choosePackage = (packageId: number) => {
    contactForm.setFieldValue('packageId', packageId);
    scrollToSection(SECTION_ID.contact);
  };

  return (
    <main style={{ minHeight: '100vh', background: token.colorBgLayout }} data-testid="landing-page">
      <header style={{ background: token.colorBgContainer, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
        <Flex
          align="center"
          justify="space-between"
          wrap
          gap={token.marginSM}
          style={{ maxWidth: CONTENT_MAX_WIDTH, margin: '0 auto', padding: `${token.paddingSM}px ${token.padding}px` }}
        >
          <BrandMark size="md" />
          <Flex align="center" gap={token.marginXS} wrap>
            <nav aria-label={t('screens.SCR-70')}>
              <Flex gap={token.marginXXS} wrap>
                <Button type="text" href={`#${SECTION_ID.features}`}>
                  {t('landing.navFeatures')}
                </Button>
                <Button type="text" href={`#${SECTION_ID.pricing}`}>
                  {t('landing.navPricing')}
                </Button>
                <Button type="text" href={`#${SECTION_ID.contact}`}>
                  {t('landing.navContact')}
                </Button>
              </Flex>
            </nav>
            <LanguageSwitcher />
          </Flex>
        </Flex>
      </header>

      <Section>
        <Row gutter={[token.marginXL, token.marginXL]} align="middle">
          <Col xs={24} lg={14}>
            <Flex vertical gap={token.margin}>
              <Typography.Title level={1} style={{ margin: 0 }} data-page-title>
                {t('landing.heroTitle')}
              </Typography.Title>
              <Typography.Paragraph type="secondary" style={{ fontSize: token.fontSizeLG, margin: 0 }}>
                {t('landing.heroSubtitle')}
              </Typography.Paragraph>
              <Flex gap={token.marginSM} wrap>
                <Button type="primary" size="large" onClick={() => scrollToSection(SECTION_ID.contact)}>
                  {t('landing.heroContact')}
                </Button>
                <Button size="large" onClick={() => scrollToSection(SECTION_ID.pricing)}>
                  {t('landing.heroPricing')}
                </Button>
              </Flex>
            </Flex>
          </Col>
          <Col xs={24} lg={10}>
            <TenantLoginBox />
          </Col>
        </Row>
      </Section>

      <Section id={SECTION_ID.features} title={t('landing.featuresTitle')}>
        <Row gutter={[token.margin, token.margin]}>
          {FEATURES.map((feature) => (
            <Col xs={24} sm={12} lg={6} key={feature.key}>
              <Card style={{ height: '100%' }}>
                <Flex vertical gap={token.marginXS}>
                  <span style={{ fontSize: token.fontSizeHeading3, color: token.colorPrimary }} aria-hidden>
                    {feature.icon}
                  </span>
                  <Typography.Text strong>{t(`landing.feature.${feature.key}Title`)}</Typography.Text>
                  <Typography.Text type="secondary">{t(`landing.feature.${feature.key}Body`)}</Typography.Text>
                </Flex>
              </Card>
            </Col>
          ))}
        </Row>
      </Section>

      <Section id={SECTION_ID.pricing} title={t('landing.pricingTitle')}>
        <Flex vertical gap={token.margin}>
          <PricingSection onChoose={choosePackage} />
          <Typography.Text type="secondary" style={{ textAlign: 'center' }}>
            {t('landing.pricingNote')}
          </Typography.Text>
        </Flex>
      </Section>

      <Section id={SECTION_ID.contact} title={t('landing.contactTitle')}>
        <Card style={{ maxWidth: CONTACT_MAX_WIDTH, margin: '0 auto' }}>
          <Typography.Paragraph type="secondary">{t('landing.contactSubtitle')}</Typography.Paragraph>
          <ContactRequestForm form={contactForm} />
        </Card>
      </Section>

      <footer style={{ padding: token.paddingLG, textAlign: 'center' }}>
        <Typography.Text type="secondary">{t('landing.footer', { year: new Date().getFullYear() })}</Typography.Text>
      </footer>
    </main>
  );
}
