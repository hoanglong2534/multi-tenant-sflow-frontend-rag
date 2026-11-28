/**
 * Thanh nút "Đăng ký tư vấn" nổi ở đáy màn trên điện thoại. Ẩn khi phần mở đầu (đã có nút này) hoặc phần form tư vấn đang
 * hiện trên màn, để không che nút gửi của form.
 */
import { Button } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Props của `MobileCtaBar`. */
interface MobileCtaBarProps {
  /** Mã neo các phần mà khi đang hiện thì thanh ẩn đi. */
  hideWhenVisibleIds: string[];
  /** Bấm nút. */
  onContact: () => void;
}

/** Thanh nút nổi ở đáy màn điện thoại. */
export function MobileCtaBar({ hideWhenVisibleIds, onContact }: MobileCtaBarProps) {
  const { t } = useTranslation('a_platform');
  const [visibleIds, setVisibleIds] = useState<Set<string>>(() => new Set(hideWhenVisibleIds));
  const idsKey = hideWhenVisibleIds.join(',');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      setVisibleIds((current) => {
        const next = new Set(current);
        entries.forEach((entry) => (entry.isIntersecting ? next.add(entry.target.id) : next.delete(entry.target.id)));
        return next;
      });
    });
    idsKey.split(',').forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [idsKey]);

  const hidden = visibleIds.size > 0;
  return (
    <div className={`sl-mobile-cta${hidden ? ' is-hidden' : ''}`} aria-hidden={hidden} data-testid="landing-mobile-cta">
      <Button type="primary" size="large" block onClick={onContact} tabIndex={hidden ? -1 : undefined}>
        {t('landing.cta.contact')}
      </Button>
    </div>
  );
}
