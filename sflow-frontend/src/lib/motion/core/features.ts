/**
 * Bộ tính năng của Motion (hoạt cảnh, cử chỉ, layout) — tải lười qua LazyMotion ở components/motion/MotionScope.tsx,
 * chỉ khi có thành phần chuyển động đầu tiên được vẽ. Chọn `domMax` vì các hiệu ứng bố cục sau này cần layout animation.
 */
export { domMax as default } from 'motion/react';
