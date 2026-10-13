/**
 * Bộ tính năng của Motion (hoạt cảnh, cử chỉ, layout) — tải lười qua LazyMotion ở components/motion/MotionScope.tsx,
 * chỉ khi có thành phần chuyển động đầu tiên được vẽ. `domMax` vì tầng 4 cần layout animation (HU-07).
 */
export { domMax as default } from 'motion/react';
