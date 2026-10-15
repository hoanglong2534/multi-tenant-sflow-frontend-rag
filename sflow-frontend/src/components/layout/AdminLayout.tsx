/** Khung trang của khu quản trị nền tảng — nhận diện mặc định nền tảng, menu sáu nhóm. */
import { Flex, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { BrandMark } from '@/components/brand/BrandMark';

import { adminMenu } from './menu/adminMenu';
import { ShellLayout } from './ShellLayout';

/** Khung trang khu quản trị nền tảng. */
export function AdminLayout() {
  const { t } = useTranslation('common');
  return (
    <ShellLayout
      tree="admin"
      tenantCode={null}
      menu={adminMenu}
      brand={
        <Flex vertical>
          <BrandMark size="sm" />
          <Typography.Text type="secondary">{t('layout.platformTitle')}</Typography.Text>
        </Flex>
      }
    />
  );
}
