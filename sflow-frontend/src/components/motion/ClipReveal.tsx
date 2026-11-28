/**
 * Hiệu ứng hé lộ: khối hiện ra từ dưới lên sau một khung cắt, phần bên trong phóng nhẹ về cỡ thật rồi trôi lên xuống một lượt
 * (tổng dưới 5 giây, không lặp). Viết bằng CSS thuần (lớp `sflow-clip-reveal-*` ở lib/motion/motion.css), không dùng thư viện
 * Motion — màn đăng nhập dùng nó mà phải nhẹ. Đổi `key` của thành phần để chạy lại (ví dụ khi đổi logo đang xem trước).
 */
import { useEffect, useState, type AnimationEvent, type CSSProperties, type ReactNode } from 'react';

import { markPlayedOnce, shouldPlayOnce } from '@/lib/motion';

/** Tên hoạt cảnh kết thúc sau cùng: trôi nhẹ ở chế độ đầy đủ, mờ dần ở chế độ giảm chuyển động. */
const LAST_ANIMATIONS = ['sflow-clip-drift', 'sflow-fade-in'];

/** Tham số của khối hé lộ. */
interface ClipRevealProps {
  /** Nội dung được hé lộ. */
  children: ReactNode;
  /** Có thì chỉ chạy lần đầu trong một lần tải trang; bỏ trống thì chạy mỗi lần gắn. */
  playOnceKey?: string;
  /** Kiểu của khối ngoài (bề rộng, căn lề). */
  style?: CSSProperties;
  /** Khoá cho kiểm thử. */
  testId?: string;
}

/** Khối hé lộ bằng khung cắt khi gắn; chạy xong thì gỡ lớp để không còn gì bám lại. */
export function ClipReveal({ children, playOnceKey, style, testId }: ClipRevealProps) {
  // Quyết một lần lúc gắn; gỡ lớp khi hoạt cảnh cuối xong để vẽ lại không làm nó chạy lại
  const [playing, setPlaying] = useState(() => shouldPlayOnce(playOnceKey));

  useEffect(() => {
    markPlayedOnce(playOnceKey);
  }, [playOnceKey]);

  const onAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    // Hoạt cảnh của phần tử con (vẽ nét trong hình) cũng nổi lên tới đây — chỉ nhận hoạt cảnh của chính hai lớp khung
    const isFrame = event.target === event.currentTarget || (event.target as HTMLElement).parentElement === event.currentTarget;
    if (isFrame && LAST_ANIMATIONS.includes(event.animationName)) setPlaying(false);
  };

  return (
    <div
      className={playing ? 'sflow-clip-reveal sflow-clip-reveal-play' : 'sflow-clip-reveal'}
      style={style}
      onAnimationEnd={onAnimationEnd}
      data-testid={testId}
    >
      <div className="sflow-clip-reveal-inner">{children}</div>
    </div>
  );
}
