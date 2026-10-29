/**
 * Thanh nút neo ở đáy màn trên điện thoại (nút gửi đơn, khối hành động của chi tiết đơn): luôn ở mép dưới màn dù trang ngắn
 * hay dài, để người dùng không phải cuộn tìm nút. Chỗ đặt thanh có một khoảng trống cao bằng thanh, để phần cuối trang không
 * bị thanh che. Trên máy tính chỉ vẽ nội dung, không thêm gì. Bố cục ở lớp `sflow-phone-sticky-bar` (lib/theme/responsive.css).
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { useViewport } from '@/hooks/useViewport';

/** Props của `PhoneStickyBar`. */
interface PhoneStickyBarProps {
  /** Các nút của thanh. */
  children: ReactNode;
  /** Mã kiểm thử gắn lên thanh (chỉ trên điện thoại). */
  testId?: string;
}

/** Thanh nút neo đáy màn trên điện thoại; đặt ở cuối nội dung trang. */
export function PhoneStickyBar({ children, testId = 'phone-sticky-bar' }: PhoneStickyBarProps) {
  const { isPhone } = useViewport();
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState(0);

  // Khoảng chừa cao đúng bằng thanh — thanh cao thêm khi nút xuống hàng hoặc máy có vạch an toàn ở đáy
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!isPhone || !bar) return;
    const observer = new ResizeObserver(() => setBarHeight(bar.offsetHeight));
    observer.observe(bar);
    return () => observer.disconnect();
  }, [isPhone]);

  if (!isPhone) return <>{children}</>;
  return (
    <>
      <div aria-hidden style={{ height: barHeight }} />
      <div ref={barRef} className="sflow-phone-sticky-bar" data-testid={testId}>
        {children}
      </div>
    </>
  );
}
