/**
 * Dải báo "màn này dành cho máy tính" ở đầu vùng nội dung: hiện khi màn đang mở chỉ dành cho máy tính (dựng mẫu đơn, cấu hình
 * quy trình, quản trị…) mà cửa sổ hẹp hơn 1280 px. Nội dung màn vẫn hiện và vẫn dùng được; người dùng đóng thì không hiện lại
 * tới khi kết thúc phiên.
 */
import { Alert, theme } from 'antd';
import { useTranslation } from 'react-i18next';

import { isMobileScreen, type ScreenCode } from '@/config/screens';
import { useViewport } from '@/hooks/useViewport';
import { useUiStore } from '@/lib/store/uiStore';

/** Tham số của dải báo màn máy tính. */
interface DesktopOnlyNoticeProps {
  /** Màn đang mở; `null` khi không khớp màn nào (không hiện dải). */
  current: ScreenCode | null;
}

/** Dải báo khuyên dùng máy tính; không đủ điều kiện thì không vẽ gì. */
export function DesktopOnlyNotice({ current }: DesktopOnlyNoticeProps) {
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const { isPhone, isBelowDesktop } = useViewport();
  const dismissed = useUiStore((state) => state.desktopNoticeDismissed);
  const dismiss = useUiStore((state) => state.dismissDesktopNotice);

  if (current === null || isMobileScreen(current) || !isBelowDesktop || dismissed) return null;
  return (
    <div style={{ paddingInline: isPhone ? token.padding : token.paddingXL, paddingTop: token.padding }}>
      <Alert type="warning" showIcon closable data-testid="desktop-only-notice" message={t('layout.desktopOnly')} onClose={dismiss} />
    </div>
  );
}
