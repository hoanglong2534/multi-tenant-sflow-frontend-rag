/**
 * Logo + tên của doanh nghiệp. Chưa cấu hình logo → chữ SFLOW mặc định của nền tảng, KHÔNG để trống.
 * Dùng ở màn đăng nhập doanh nghiệp, khung trang, trang trạng thái và phần xem trước ở trang Nhận diện doanh nghiệp.
 */
import { Flex, theme, Typography } from 'antd';

import type { Branding } from '@/lib/theme/tenantTheme';

import { BrandMark } from './BrandMark';

/** Số dòng tối đa của tên doanh nghiệp khi xếp ngang cạnh logo. */
const INLINE_NAME_ROWS = 3;

/** Tham số của logo doanh nghiệp. */
interface TenantLogoProps {
  /** Nhận diện của doanh nghiệp (logo, tên); `null` khi chưa tải được — hiện chữ SFLOW. */
  branding: Branding | null;
  /** Mã doanh nghiệp hiện dưới tên ở màn đăng nhập. */
  tenantCode?: string | null;
  /** Cách xếp: `stacked` logo lớn trên tên (màn đăng nhập), `inline` logo nhỏ cạnh tên (thanh bên); mặc định `inline`. */
  layout?: 'stacked' | 'inline';
}

/** Logo và tên doanh nghiệp, xếp ngang (`inline`) hoặc chồng dọc (`stacked`). */
export function TenantLogo({ branding, tenantCode, layout = 'inline' }: TenantLogoProps) {
  const { token } = theme.useToken();
  const logoSize = layout === 'stacked' ? token.controlHeightLG * 1.5 : token.controlHeight;
  const logo = branding?.logoUrl ? (
    <img src={branding.logoUrl} alt={branding.displayName ?? ''} style={{ height: logoSize, maxWidth: logoSize * 3, objectFit: 'contain' }} />
  ) : (
    <BrandMark size={layout === 'stacked' ? 'lg' : 'sm'} />
  );

  if (!branding?.displayName) return logo;
  // Thanh bên hẹp (cạnh logo chỉ còn ~110 px): tên dài xuống tối đa ba dòng, quá nữa mới cắt "…" kèm chú giải — một dòng
  // thì tên công ty thường bị cắt mất phần cuối
  const nameEllipsis = layout === 'inline' ? { rows: INLINE_NAME_ROWS, tooltip: branding.displayName } : false;
  return (
    <Flex vertical={layout === 'stacked'} align="center" gap={layout === 'stacked' ? token.marginXS : token.marginSM} style={{ minWidth: 0 }}>
      {logo}
      <Typography.Paragraph
        strong
        ellipsis={nameEllipsis}
        style={{ fontSize: layout === 'stacked' ? token.fontSizeLG : token.fontSize, textAlign: layout === 'stacked' ? 'center' : 'start', marginBottom: 0, minWidth: 0 }}
      >
        {branding.displayName}
      </Typography.Paragraph>
      {tenantCode ? <Typography.Text type="secondary">{tenantCode}</Typography.Text> : null}
    </Flex>
  );
}
