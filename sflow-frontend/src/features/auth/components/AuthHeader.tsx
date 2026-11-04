/**
 * Phần đầu thẻ của các màn trước đăng nhập: khu nền tảng → chữ SFLOW + "Quản trị nền tảng";
 * khu doanh nghiệp → logo, tên doanh nghiệp, mã doanh nghiệp; không tải được nhận diện thì chữ SFLOW + mã doanh nghiệp
 * (không ghi "Quản trị nền tảng" — người dùng đang ở cửa doanh nghiệp).
 */
import { Skeleton, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';
import { TenantLogo } from '@/components/brand/TenantLogo';

import type { LoginBrandingResponse } from '../types/auth';

/** Tham số của phần đầu thẻ đăng nhập. */
interface AuthHeaderProps {
  /** Mã doanh nghiệp hiện dưới logo; `null` ở cửa đăng nhập quản trị nền tảng. */
  tenantCode: string | null;
  /** Logo, tên doanh nghiệp để hiện; `null` thì hiện chữ SFLOW. */
  branding: LoginBrandingResponse | null;
  /** Đang tải nhận diện — hiện khung xương thay logo. */
  loading?: boolean;
  /** Tiêu đề phụ dưới logo (ví dụ tên màn). */
  title?: string;
}

/** Đầu thẻ của màn trước đăng nhập; đang tải nhận diện thì hiện khung xương. */
export function AuthHeader({ tenantCode, branding, loading = false, title }: AuthHeaderProps) {
  const { t } = useTranslation('b_auth');
  if (loading) return <Skeleton.Avatar active size="large" shape="square" />;
  return (
    <>
      {tenantCode && branding ? (
        <TenantLogo branding={branding} tenantCode={tenantCode} layout="stacked" />
      ) : (
        <>
          <BrandMark size="lg" />
          {tenantCode ? (
            <Typography.Text strong type="secondary" code>
              {tenantCode}
            </Typography.Text>
          ) : (
            <Typography.Text strong type="secondary">
              {t('login.platformTitle')}
            </Typography.Text>
          )}
        </>
      )}
      {title ? (
        <Typography.Title level={4} style={{ margin: 0 }}>
          {title}
        </Typography.Title>
      ) : null}
    </>
  );
}
