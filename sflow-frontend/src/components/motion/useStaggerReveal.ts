/**
 * Hiện lệch nhịp: các ô, thẻ, hàng trong một khối lần lượt mờ dần vào và trồi lên, mỗi phần tử trễ hơn phần tử trước một nhịp
 * (tổng trễ có trần). Chỉ chạy MỘT lần, khi dữ liệu của khối nạp xong lần đầu — phân trang, lọc, nạp lại sau đó không chạy lại.
 * Viết bằng Web Animations API của trình duyệt (`Element.animate`), không cần thư viện Motion; giảm chuyển động thì cả khối chỉ
 * mờ dần cùng lúc. Hoạt cảnh dùng `fill: 'backwards'` nên chạy xong không còn gì bám lại trên phần tử.
 */
import { useEffect, useRef, type RefObject } from 'react';

import { cubicBezier, getMotionPreferences, motionDistance, motionMs, motionStagger } from '@/lib/motion';

/** Tuỳ chọn của hiệu ứng lệch nhịp. */
interface StaggerRevealOptions {
  /** Bộ chọn các phần tử chạy lệch nhịp bên trong khối; bỏ trống = các con trực tiếp của khối. */
  selector?: string;
}

/** Lấy các phần tử sẽ chạy lệch nhịp trong khối. */
function revealTargets(container: HTMLElement, selector: string | undefined): HTMLElement[] {
  const found = selector ? container.querySelectorAll<HTMLElement>(selector) : container.children;
  return Array.from(found).filter((element): element is HTMLElement => element instanceof HTMLElement);
}

/** Chạy hiệu ứng cho các phần tử; trả danh sách hoạt cảnh để huỷ khi gỡ khối. */
function playStagger(targets: HTMLElement[]): Animation[] {
  const { reduced, timeScale } = getMotionPreferences();
  if (reduced) {
    return targets.map((element) => element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: motionMs('micro'), fill: 'backwards' }));
  }
  const stepMs = motionStagger.step * 1000 * timeScale;
  const maxDelayMs = motionStagger.max * 1000 * timeScale;
  const keyframes = [
    { opacity: 0, transform: `translateY(${motionDistance.enter}px)` },
    { opacity: 1, transform: 'none' },
  ];
  return targets.map((element, index) =>
    element.animate(keyframes, {
      duration: motionMs('ui'),
      delay: Math.min(index * stepMs, maxDelayMs),
      easing: cubicBezier('out'),
      fill: 'backwards',
    }),
  );
}

/**
 * Gắn hiệu ứng lệch nhịp cho một khối. Trả `ref` để gắn vào khối; `ready` = dữ liệu đã có (khối đã vẽ đủ phần tử).
 * @example const gridRef = useStaggerReveal<HTMLDivElement>(data !== undefined); … <div ref={gridRef}>{thẻ}</div>
 */
export function useStaggerReveal<T extends HTMLElement>(ready: boolean, options: StaggerRevealOptions = {}): RefObject<T> {
  const containerRef = useRef<T>(null);
  const playedRef = useRef(false);
  const { selector } = options;

  useEffect(() => {
    const container = containerRef.current;
    if (!ready || playedRef.current || !container) return undefined;
    const targets = revealTargets(container, selector);
    if (targets.length === 0) return undefined;
    playedRef.current = true;
    const animations = playStagger(targets);
    return () => {
      // Gỡ giữa chừng (StrictMode chạy hiệu ứng hai lần, đổi trang khi đang chạy): huỷ hoạt cảnh treo và cho lần sau chạy lại.
      // Đã chạy xong thì giữ cờ — dữ liệu nạp lại (phân trang) không làm khối chạy lại.
      const unfinished = animations.some((animation) => animation.playState !== 'finished');
      animations.forEach((animation) => animation.cancel());
      if (unfinished) playedRef.current = false;
    };
  }, [ready, selector]);

  return containerRef;
}
