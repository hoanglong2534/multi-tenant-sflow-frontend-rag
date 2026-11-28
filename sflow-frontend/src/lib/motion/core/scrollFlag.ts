/**
 * Đường dự phòng cho hiệu ứng thanh trên đổi nền khi cuộn.
 * Trình duyệt có CSS scroll-driven animations thì motion.css tự làm, hook này không gắn gì.
 * Trình duyệt chưa có (Firefox bản chính thức, 13/10/2026) → gắn `data-scrolled="true|false"` lên phần tử
 * để motion.css chuyển bằng transition. Lắng nghe cuộn dạng passive, gộp theo khung hình.
 */
import { useEffect, type RefObject } from 'react';

const SCROLLED_AFTER_PX = 4;

/** `true` khi trình duyệt có CSS scroll-driven animations. */
export function supportsScrollTimeline(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timeline: scroll()')
  );
}

/** Gắn `data-scrolled` lên phần tử theo vị trí cuộn — chỉ khi trình duyệt không có scroll-driven animations. */
export function useScrolledFlag(ref: RefObject<HTMLElement>): void {
  useEffect(() => {
    const element = ref.current;
    if (!element || supportsScrollTimeline()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      element.dataset.scrolled = window.scrollY > SCROLLED_AFTER_PX ? 'true' : 'false';
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ref]);
}
