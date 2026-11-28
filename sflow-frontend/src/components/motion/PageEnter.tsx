/**
 * Vỏ của mỗi màn (routes/screenRoutes.tsx): hiệu ứng vào DỰ PHÒNG bằng CSS cho màn hiện ra không qua
 * View Transitions — trình duyệt không hỗ trợ, nút Quay lại, chuyển hướng, giảm chuyển động (chỉ mờ dần).
 *
 * Quyết định một lần lúc gắn. KHÔNG mang lớp hoạt cảnh khi:
 * - màn gắn trong lúc View Transition đang chạy (View Transition đã lo);
 * - là màn ĐẦU TIÊN của lần tải trang: nó hiện ngay, hoặc lộ ra khi màn chờ mờ đi. Cho màn đầu đi lên từ
 *   opacity 0 thì trình duyệt không ghi nhận lần vẽ có nội dung (đo 13/10/2026: chỉ có first-paint, không có
 *   first-contentful-paint) — Lighthouse báo NO_FCP và chỉ số FCP/LCP của người dùng thật hỏng theo.
 * Màn mang lớp thì gỡ lớp khi hoạt cảnh xong — để không gì làm nó chạy lại (đổi tốc độ ở trang
 * demo, một View Transition khác bắt đầu), và để khối này không còn hoạt cảnh nào bám vào.
 * Lớp `sflow-page` luôn có, để kiểm thử và CSS nhắm được vỏ màn.
 */
import { useState, type AnimationEvent, type ReactNode } from 'react';

import { isBootDone, isViewTransitionRunning } from '@/lib/motion';

/** Vỏ màn: gắn lớp hiệu ứng vào khi cần, gỡ khi hoạt cảnh xong. */
export function PageEnter({ children }: { children: ReactNode }) {
  const [entering, setEntering] = useState(() => isBootDone() && !isViewTransitionRunning());
  const onAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    // Sự kiện nổi lên từ hoạt cảnh của phần tử con (antd…) — chỉ nhận của chính vỏ màn
    if (event.target === event.currentTarget) setEntering(false);
  };
  return (
    <div className={entering ? 'sflow-page sflow-page-enter' : 'sflow-page'} onAnimationEnd={onAnimationEnd}>
      {children}
    </div>
  );
}
