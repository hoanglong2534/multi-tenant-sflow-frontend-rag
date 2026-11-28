/**
 * Dải "Bạn đang thay mặt … duyệt đơn tới hết ngày …" ở đầu vùng nội dung của mọi màn khu doanh nghiệp — hiện khi người khác
 * đang uỷ quyền phê duyệt cho người đăng nhập. Dữ liệu lấy từ phiên, không gọi thêm API.
 */
import { Alert, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { useViewport } from '@/hooks/useViewport';
import { useSessionStore } from '@/lib/store/sessionStore';
import { formatDate } from '@/utils/format/dateTime';

/** Dải báo đang xử lý thay theo uỷ quyền; không có uỷ quyền nào đang hiệu lực thì không hiện gì. */
export function ActingForBanner() {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  const actingFor = useSessionStore((state) => state.actingFor);
  if (actingFor.length === 0) return null;
  return (
    <div style={{ paddingInline: isPhone ? token.padding : token.paddingXL, paddingTop: token.padding }}>
      {actingFor.map((item) => (
        <Alert
          key={`${item.fullName}-${item.toDate}`}
          type="info"
          showIcon
          banner
          data-testid="acting-for"
          style={{ marginBottom: token.marginXS }}
          message={t('layout.actingFor', { name: item.fullName, date: formatDate(item.toDate) })}
        />
      ))}
    </div>
  );
}
