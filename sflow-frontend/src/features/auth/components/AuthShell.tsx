/**
 * Khung toàn màn của các màn trước đăng nhập và hai trang chặn của lần đăng nhập đầu (đổi mật khẩu bắt buộc, quyền riêng tư).
 * Bố cục theo Figma: dải giới thiệu bên trái (logo, hình minh hoạ hé lộ dần, khẩu hiệu — ẩn trên điện thoại) · thẻ nội dung
 * bên phải rộng tối đa 420 px.
 * Không có khung trang (thanh bên, thanh trên). Các màn trước đăng nhập có lối quay về trang giới thiệu (logo và liên kết ở chân thẻ).
 */
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Card, Col, Flex, Grid, Row, theme, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { ClipReveal } from '@/components/motion/ClipReveal';
import { SplitText } from '@/components/motion/SplitText';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { pathOf } from '@/config/screens';
import { layoutSize } from '@/lib/theme/tokens';

import { LoginIllustration } from './LoginIllustration';

/** Tham số của khung màn trước đăng nhập. */
interface AuthShellProps {
  /** Phần đầu thẻ: logo + tên doanh nghiệp, hoặc tiêu đề phạm vi nền tảng */
  header: ReactNode;
  /** Nội dung chính của thẻ (biểu mẫu, câu báo). */
  children: ReactNode;
  /** Bề rộng thẻ lớn hơn cho trang đọc nhiều chữ (thông báo quyền riêng tư) */
  wide?: boolean;
  /** Hiện nút đổi ngôn ngữ ở chân thẻ; mặc định có. */
  showLanguage?: boolean;
  /**
   * Có lối quay về trang giới thiệu (liên kết ở chân thẻ, logo bấm được); mặc định có. Tắt ở hai trang chặn sau đăng nhập — lúc
   * đó đã có phiên nên mở trang giới thiệu sẽ bị đưa thẳng về trang chủ.
   */
  showHomeLink?: boolean;
}

/** Khung toàn màn: dải giới thiệu + thẻ nội dung; `wide` cho thẻ rộng hơn. */
export function AuthShell({ header, children, wide = false, showLanguage = true, showHomeLink = true }: AuthShellProps) {
  const { token } = theme.useToken();
  const { t } = useTranslation('b_auth');
  const screens = Grid.useBreakpoint();
  const homePath = pathOf('SCR-70');
  return (
    <Row style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      {screens.lg && !wide ? (
        <Col lg={12} style={{ background: token.colorBgContainer }}>
          <Flex vertical justify="center" align="center" gap={token.margin} style={{ height: '100%', padding: token.paddingXL }}>
            {showHomeLink ? (
              <TransitionLink to={homePath} aria-label={t('shell.backToHome')}>
                <BrandMark size="lg" />
              </TransitionLink>
            ) : (
              <BrandMark size="lg" />
            )}
            <ClipReveal playOnceKey="auth-illustration-clip" style={{ width: '100%', maxWidth: layoutSize.authCardMaxWidth }} testId="auth-illustration">
              <LoginIllustration />
            </ClipReveal>
            <Typography.Title level={3} style={{ margin: 0, textAlign: 'center' }}>
              <SplitText text={t('shell.tagline')} playOnceKey="auth-tagline" />
            </Typography.Title>
            <Typography.Text type="secondary" style={{ maxWidth: layoutSize.authCardMaxWidth, textAlign: 'center' }}>
              {t('shell.subtitle')}
            </Typography.Text>
          </Flex>
        </Col>
      ) : null}
      <Col xs={24} lg={wide ? 24 : 12}>
        {/* Vùng nội dung chính của trang — trình đọc màn hình nhảy thẳng tới đây */}
        <Flex component="main" justify="center" align="center" style={{ minHeight: '100vh', padding: token.padding }}>
          <Card style={{ width: '100%', maxWidth: wide ? layoutSize.authCardMaxWidth * 2 : layoutSize.authCardMaxWidth }}>
            <Flex vertical gap={token.marginLG}>
              <Flex vertical align="center" gap={token.marginXS}>
                {header}
              </Flex>
              {children}
              {showLanguage || showHomeLink ? (
                <Flex justify="space-between" align="center" wrap gap={token.marginXS}>
                  {showLanguage ? <LanguageSwitcher /> : <span />}
                  {showHomeLink ? (
                    <TransitionLink to={homePath} data-testid="auth-back-home">
                      <ArrowLeftOutlined aria-hidden /> {t('shell.backToHome')}
                    </TransitionLink>
                  ) : null}
                </Flex>
              ) : null}
            </Flex>
          </Card>
        </Flex>
      </Col>
    </Row>
  );
}
