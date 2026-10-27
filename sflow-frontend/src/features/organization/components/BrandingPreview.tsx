/**
 * Khối xem trước của trang Nhận diện doanh nghiệp: mô phỏng thu nhỏ thanh điều hướng của ứng dụng và màn đăng nhập với
 * logo, màu chủ đạo, tên hiển thị đang chọn (chưa cần lưu). Màu chủ đạo đi vào theme antd riêng của khối này nên nút và
 * mục menu đổi màu đúng như sau khi lưu. Logo trên thẻ đăng nhập thu nhỏ hé lộ dần mỗi lần đổi logo.
 */
import { Button, Card, ConfigProvider, Flex, Input, theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { TenantLogo } from '@/components/brand/TenantLogo';
import { ClipReveal } from '@/components/motion/ClipReveal';
import { buildTheme, type Branding } from '@/lib/theme/tenantTheme';

/** Bề rộng thanh bên thu nhỏ, điểm ảnh. */
const MINI_SIDER_WIDTH = 200;
/** Bề rộng thẻ đăng nhập thu nhỏ, điểm ảnh. */
const MINI_LOGIN_WIDTH = 260;

/** Props của `BrandingPreview`. */
interface BrandingPreviewProps {
  /** Nhận diện đang chọn trên biểu mẫu. */
  branding: Branding;
}

/** Thanh bên thu nhỏ: logo, tên, một mục menu đang chọn và một mục thường. */
function MiniShell({ branding }: BrandingPreviewProps) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const item = { padding: `${token.paddingXS}px ${token.paddingSM}px`, borderRadius: token.borderRadius };
  return (
    <Flex vertical gap={token.marginXS} style={{ width: MINI_SIDER_WIDTH, padding: token.paddingSM, border: `1px solid ${token.colorBorderSecondary}`, borderRadius: token.borderRadiusLG }}>
      <div style={{ marginBottom: token.marginXS }}>
        <TenantLogo branding={branding} />
      </div>
      <div data-testid="preview-selected-item" style={{ ...item, background: token.colorPrimary, color: token.colorTextLightSolid }}>
        {t('branding.previewMenuItem')}
      </div>
      <div style={{ ...item, color: token.colorTextSecondary }}>{t('branding.previewMenuOther')}</div>
    </Flex>
  );
}

/** Thẻ đăng nhập thu nhỏ: logo, tên, ô tên đăng nhập, nút đăng nhập màu chủ đạo. */
function MiniLogin({ branding }: BrandingPreviewProps) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  return (
    <Card size="small" style={{ width: MINI_LOGIN_WIDTH }}>
      <Flex vertical gap={token.marginSM} align="stretch">
        {/* Đổi logo thì gắn lại khối hé lộ để hiệu ứng chạy lại với logo mới */}
        <ClipReveal key={branding.logoUrl ?? 'default'} testId="preview-logo-reveal">
          <Flex justify="center">
            <TenantLogo branding={branding} layout="stacked" />
          </Flex>
        </ClipReveal>
        <Input size="small" placeholder={t('branding.previewUsername')} readOnly tabIndex={-1} />
        <Button type="primary" size="small" block tabIndex={-1}>
          {t('branding.previewLoginButton')}
        </Button>
      </Flex>
    </Card>
  );
}

/** Hai bản xem trước đặt cạnh nhau, dùng theme theo màu đang chọn. */
export function BrandingPreview({ branding }: BrandingPreviewProps) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  return (
    <ConfigProvider theme={buildTheme({ primaryColor: branding.primaryColor })}>
      <Flex gap={token.marginLG} wrap align="flex-start" aria-label={t('branding.preview')}>
        <Flex vertical gap={token.marginXS}>
          <Typography.Text type="secondary">{t('branding.previewShell')}</Typography.Text>
          <MiniShell branding={branding} />
        </Flex>
        <Flex vertical gap={token.marginXS}>
          <Typography.Text type="secondary">{t('branding.previewLogin')}</Typography.Text>
          <MiniLogin branding={branding} />
        </Flex>
      </Flex>
    </ConfigProvider>
  );
}
