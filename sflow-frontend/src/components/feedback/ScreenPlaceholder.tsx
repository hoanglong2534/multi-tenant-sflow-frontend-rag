/**
 * Trang GIỮ CHỖ của màn chưa dựng — hiện mã màn, tên màn và trạng thái "chưa dựng", để bấm đi được khắp hai cây
 * điều hướng ngay từ bản nền. Mỗi tệp trang giữ chỗ chỉ gọi thành phần này.
 */
import { Result, Tag } from 'antd';
import { useTranslation } from 'react-i18next';

import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { screenOf, type ScreenCode } from '@/config/screens';

/** Trang giữ chỗ của một màn chưa dựng. */
export function ScreenPlaceholder({ code }: { code: ScreenCode }) {
  const { ns } = screenOf(code);
  const { t } = useTranslation([ns, 'common']);
  const name = t(`${ns}:screens.${code}`);
  return (
    <PageContainer>
      <PageHeader title={name} extra={<Tag>{code}</Tag>} />
      <Result status="info" title={t('common:placeholder.title', { code })} subTitle={t('common:placeholder.description', { name })} />
    </PageContainer>
  );
}
