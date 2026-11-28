/** Chữ thương hiệu SFLOW tô bằng màu chủ đạo ĐANG ÁP — đổi theo doanh nghiệp qua token, không viết mã màu. */
import { theme, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

const SIZES = { sm: 20, md: 28, lg: 40 } as const;

/** Chữ thương hiệu SFLOW, ba cỡ `sm` · `md` · `lg`. */
export function BrandMark({ size = 'md' }: { size?: keyof typeof SIZES }) {
  const { token } = theme.useToken();
  const { t } = useTranslation('common');
  return (
    <Typography.Text
      strong
      style={{ color: token.colorPrimary, fontSize: SIZES[size], fontWeight: 800, lineHeight: 1, whiteSpace: 'nowrap', flexShrink: 0 }}
    >
      {t('brand.name')}
    </Typography.Text>
  );
}
