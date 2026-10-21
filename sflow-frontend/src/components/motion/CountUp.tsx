/**
 * Hiệu ứng số đếm: con số chạy từ 0 lên giá trị thật khi ô số lần đầu hiện trong khung nhìn. Dùng `animate()` và
 * `inView` của thư viện Motion (bản cho DOM, không cần bọc MotionScope) — chỉ nằm trong gói của các màn có ô số.
 *
 * Luôn vẽ sẵn giá trị thật: hiệu ứng lỗi hay không chạy thì người xem vẫn thấy đúng số. Trong lúc đếm, phần tử mang
 * thuộc tính `data-counting` (kiểm thử chờ thuộc tính này biến mất rồi mới đọc số).
 */
import { animate, inView } from 'motion';
import { useLayoutEffect, useRef, useState } from 'react';

import { motionEase, motionSeconds, useReducedMotion } from '@/lib/motion';

/** Tham số của ô số đếm. */
interface CountUpProps {
  /** Giá trị thật cần hiện. */
  value: number;
  /** Định dạng một giá trị để hiện (số, tiền, phần trăm); được gọi cả với giá trị trung gian lúc đang đếm. */
  format: (value: number) => string;
}

/** Phần tử có đang nằm trong khung nhìn ngay lúc này không. */
function isInViewport(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  return rect.top < window.innerHeight && rect.bottom > 0;
}

/** Con số chạy từ 0 lên `value` một lần khi vào khung nhìn; giảm chuyển động thì hiện ngay số thật. */
export function CountUp({ value, format }: CountUpProps) {
  const reduced = useReducedMotion();
  const elementRef = useRef<HTMLSpanElement>(null);
  // Hàm định dạng thường là hàm viết thẳng trong JSX (đổi mỗi lần vẽ) — giữ bản mới nhất ở ref, không đưa vào phụ thuộc
  const formatRef = useRef(format);
  formatRef.current = format;
  const finishedRef = useRef(false);
  const [shownText, setShownText] = useState<string | null>(null);
  const [counting, setCounting] = useState(false);
  const [minWidth, setMinWidth] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element || finishedRef.current) return undefined;
    if (reduced || value === 0) {
      finishedRef.current = true;
      return undefined;
    }

    const roundToInteger = Number.isInteger(value);
    let controls: ReturnType<typeof animate> | null = null;

    const start = () => {
      // Giữ bề rộng của số thật trong lúc đếm — số nhỏ ngắn hơn, không giữ thì chữ bên cạnh xô qua lại
      setMinWidth(element.getBoundingClientRect().width);
      setShownText(formatRef.current(0));
      setCounting(true);
      controls = animate(0, value, {
        duration: motionSeconds('reveal'),
        ease: [...motionEase.out],
        onUpdate: (current) => setShownText(formatRef.current(roundToInteger ? Math.round(current) : current)),
        onComplete: () => {
          finishedRef.current = true;
          setShownText(null);
          setCounting(false);
          setMinWidth(undefined);
        },
      });
    };

    // Đang trong khung nhìn thì bắt đầu ngay trước lần vẽ đầu (không để người xem thấy số thật nháy lên rồi về 0)
    let stopWatching: (() => void) | null = null;
    if (isInViewport(element)) start();
    else {
      stopWatching = inView(element, () => {
        stopWatching?.();
        start();
      });
    }

    return () => {
      stopWatching?.();
      controls?.stop();
      // Dừng giữa chừng (đổi giá trị, React StrictMode gắn lại): hiện lại số thật; lần chạy sau tự đếm lại
      setShownText(null);
      setCounting(false);
      setMinWidth(undefined);
    };
  }, [value, reduced]);

  return (
    <span
      ref={elementRef}
      data-counting={counting ? '' : undefined}
      style={{ display: 'inline-block', minWidth, fontVariantNumeric: 'tabular-nums' }}
    >
      {shownText ?? format(value)}
    </span>
  );
}
