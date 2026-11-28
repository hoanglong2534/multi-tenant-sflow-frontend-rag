/**
 * Bọc quanh TỪNG thành phần dùng Motion (Reveal, CountUp, AnimatedList… ở components/motion/) — không bọc cả ứng
 * dụng. Nhờ vậy thư viện Motion chỉ nằm trong gói của những màn thật sự dùng nó, không vào gói tải đầu
 * (đo 13/10/2026: bọc cả ứng dụng làm điểm Lighthouse trên điện thoại của màn đăng nhập doanh nghiệp tụt 75 → 73).
 *
 * - `reducedMotion` lấy từ lib/motion (hệ điều hành, hoặc công tắc của trang demo) — một nguồn cho Motion, CSS, antd.
 * - Thời lượng và đường cong mặc định = nhóm `ui` của token.
 * - LazyMotion `strict`: tính năng hoạt cảnh tải lười, dùng `m.div` (ESLint chặn `motion.div`).
 */
import { LazyMotion, MotionConfig } from 'motion/react';
import { useMemo, type ReactNode } from 'react';

import { motionTransition, useMotionPreferences } from '@/lib/motion';

const loadFeatures = () => import('@/lib/motion/core/features').then((module) => module.default);

/** Bọc một thành phần dùng Motion: tải lười tính năng hoạt cảnh, áp nhịp và giảm chuyển động chung. */
export function MotionScope({ children }: { children: ReactNode }) {
  const { reduced, timeScale } = useMotionPreferences();
  const transition = useMemo(() => motionTransition('ui', 'out', timeScale), [timeScale]);
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion={reduced ? 'always' : 'never'} transition={transition}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
