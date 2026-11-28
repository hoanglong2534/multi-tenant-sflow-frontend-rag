/**
 * Khung cửa sổ giả của phần demo: thanh tiêu đề có ba chấm, thanh địa chỉ và nhãn "Bản mô phỏng", bên dưới là nội dung cảnh.
 * Chỉ là khung trang trí — không có gì trong thanh tiêu đề bấm được.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Props của `AppWindow`. */
interface AppWindowProps {
  /** Đường dẫn giả hiện trên thanh địa chỉ. */
  address: string;
  /** Nội dung cảnh. */
  children: ReactNode;
  /** Gọi khi người xem bấm hoặc gõ phím bên trong cảnh. */
  onInteract?: () => void;
}

/** Khung cửa sổ ứng dụng giả bọc một cảnh demo. */
export function AppWindow({ address, children, onInteract }: AppWindowProps) {
  const { t } = useTranslation('a_platform');
  return (
    <div className="sl-window">
      <div className="sl-window-bar" aria-hidden>
        <span className="sl-window-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="sl-window-address">{address}</span>
      </div>
      <div className="sl-window-badge">{t('landing.demo.simulated')}</div>
      {/* Bắt cú bấm và phím ở pha bắt (capture) để biết người xem đã tự thao tác, kể cả khi nút bên trong tự xử lý */}
      <div className="sl-window-body" onClickCapture={onInteract} onKeyDownCapture={(event) => event.key !== 'Tab' && onInteract?.()}>
        {children}
      </div>
    </div>
  );
}
