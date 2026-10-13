/**
 * Logo + tên của doanh nghiệp (FR-27). Chưa cấu hình logo → chữ SFLOW mặc định của nền tảng, KHÔNG để trống (02 SCR-02 mục c).
 * Dùng ở SCR-02, SCR-08, SCR-09 và xem trước SCR-37.
 */
import { Flex, theme, Typography } from 'antd';

import type { Branding } from '@/lib/theme/tenantTheme';

import { BrandMark } from './BrandMark';

interface TenantLogoProps {
  branding: Branding | null;
  /** Mã tenant hiện dưới tên doanh nghiệp ở màn đăng nhập (02 SCR-02 mục c) */
  tenantCode?: string | null;
  layout?: 'stacked' | 'inline';
}

export function TenantLogo({ branding, tenantCode, layout = 'inline' }: TenantLogoProps) {
  const { token } = theme.useToken();
  const logoSize = layout === 'stacked' ? token.controlHeightLG * 1.5 : token.controlHeight;
  const logo = branding?.logoUrl ? (
    <img src={branding.logoUrl} alt={branding.displayName ?? ''} style={{ height: logoSize, maxWidth: logoSize * 3, objectFit: 'contain' }} />
  ) : (
    <BrandMark size={layout === 'stacked' ? 'lg' : 'sm'} />
  );

  if (!branding?.displayName) return logo;
  return (
    <Flex vertical={layout === 'stacked'} align="center" gap={layout === 'stacked' ? token.marginXS : token.marginSM} style={{ minWidth: 0 }}>
      {logo}
      <Typography.Text
        strong
        ellipsis={layout === 'inline' ? { tooltip: branding.displayName } : false}
        style={{ fontSize: layout === 'stacked' ? token.fontSizeLG : token.fontSize, textAlign: 'center' }}
      >
        {branding.displayName}
      </Typography.Text>
      {tenantCode ? <Typography.Text type="secondary">{tenantCode}</Typography.Text> : null}
    </Flex>
  );
}
