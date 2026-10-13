/**
 * Phần đầu thẻ của các màn trước đăng nhập: phạm vi nền tảng → chữ SFLOW + "Quản trị nền tảng" (02 SCR-01 mục c);
 * phạm vi tenant → logo, tên doanh nghiệp, mã tenant (02 SCR-02 mục c).
 */
import { Skeleton, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';
import { TenantLogo } from '@/components/brand/TenantLogo';

import type { LoginBrandingResponse } from '../types/auth';

interface AuthHeaderProps {
  tenantCode: string | null;
  branding: LoginBrandingResponse | null;
  loading?: boolean;
  title?: string;
}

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
          <Typography.Text strong type="secondary">
            {t('login.platformTitle')}
          </Typography.Text>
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
